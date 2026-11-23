import {
  BadGatewayException, BadRequestException, GatewayTimeoutException,
  HttpException, Injectable, ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { setTimeout as delay } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';

export class CollectionBudgetExhausted extends Error {
  constructor(readonly reason: 'request limit' | 'time limit' | 'error' = 'request limit') { super(reason); }
}

function pageParameter(value: unknown, fallback: string, name: string, maximum: number): string {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > maximum) {
    throw new BadRequestException(`${name} 값은 1 이상 ${maximum} 이하의 정수로 입력하세요.`);
  }
  return value;
}

@Injectable()
export class PublicDataClient {
  private queue: Promise<unknown> = Promise.resolve();
  private nextRequestAt = 0;
  private budget?: { limit: number; remaining: number; signal: AbortSignal };

  constructor(private readonly config: ConfigService) {}

  limitRun(requests: number, milliseconds: number) {
    const budget = { limit: requests, remaining: requests, signal: AbortSignal.timeout(milliseconds) };
    this.budget = budget;
    return {
      exhausted: () => budget.remaining === 0 || budget.signal.aborted,
      stopReason: () => budget.signal.aborted ? 'time limit' as const : 'request limit' as const,
      used: () => requests - budget.remaining,
    };
  }

  get runRequestCount() { return this.budget ? this.budget.limit - this.budget.remaining : 0; }

  async get(
    path: string,
    params: Record<string, string>,
    pagination: Record<string, unknown>,
  ): Promise<string> {
    const pageNo = pageParameter(pagination.pageNo, '1', 'pageNo', Number.MAX_SAFE_INTEGER);
    const numOfRows = pageParameter(pagination.numOfRows, '10', 'numOfRows', 1000);
    const key = this.config.get<string>('FRANCHISE_PUBLIC_DATA_SERVICE_KEY')?.trim();
    if (!key) {
      throw new ServiceUnavailableException('apps/api/.env에 FRANCHISE_PUBLIC_DATA_SERVICE_KEY 설정이 필요합니다.');
    }

    const url = new URL(`https://apis.data.go.kr/1130000/${path}`);
    url.search = new URLSearchParams({ ...params, pageNo, numOfRows, resultType: 'json', serviceKey: key }).toString();

    const interval = this.config.get<string>('FRANCHISE_PUBLIC_DATA_REQUEST_DELAY_MS')?.trim() || '500';
    const intervalMs = Number(interval);
    if (!/^\d+$/.test(interval) || intervalMs < 1 || intervalMs > 60_000) {
      throw new ServiceUnavailableException('FRANCHISE_PUBLIC_DATA_REQUEST_DELAY_MS는 1~60000 밀리초여야 합니다.');
    }
    // 모든 수집기의 페이지·관리번호 조회와 재시도를 같은 큐에 넣어 동시 호출을 막는다.
    const request = this.queue.then(() => this.request(url, key, intervalMs));
    this.queue = request.catch(() => undefined);
    return request;
  }

  private async request(url: URL, key: string, intervalMs: number): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      const budget = this.budget;
      if (budget?.signal.aborted) throw new CollectionBudgetExhausted('time limit');
      if (budget?.remaining === 0) throw new CollectionBudgetExhausted('request limit');
      const wait = Math.ceil(this.nextRequestAt - performance.now());
      if (wait > 60_000) {
        if (budget) throw new CollectionBudgetExhausted('error');
        throw new BadGatewayException('공공데이터 API 요청 한도 초과 (429), 재시도 대기 시간 초과');
      }
      if (wait > 0) {
        try { await delay(wait, undefined, { signal: budget?.signal }); }
        catch (error) {
          if (budget?.signal.aborted) throw new CollectionBudgetExhausted('time limit');
          throw error;
        }
      }
      if (budget?.signal.aborted) throw new CollectionBudgetExhausted('time limit');
      // 할당량은 페이지 수가 아니라 재시도를 포함해 실제로 보낸 요청 수로 차감한다.
      if (budget) budget.remaining--;
      this.nextRequestAt = performance.now() + intervalMs;
      let backoff = 500 * 2 ** (attempt - 1);
      try {
        const response = await fetch(url, {
          redirect: 'error',
          signal: budget ? AbortSignal.any([budget.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000),
          headers: { Accept: 'application/json' },
        });
        if (response.ok) {
          const body = await response.text();
          return this.validateJson(body, key);
        }
        await response.body?.cancel();
        const retryable = [408, 429, 500, 502, 503, 504].includes(response.status);
        if (!retryable || attempt === 3) throw new BadGatewayException(`공공데이터 API HTTP 오류 (${response.status})`);
        if (response.status === 429) {
          const retryAfter = response.headers.get('retry-after')?.trim();
          const retryMs = !retryAfter ? 0 : /^\d+$/.test(retryAfter)
            ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
          backoff = Math.max(backoff * 4, Number.isNaN(retryMs) ? 0 : retryMs);
          if (backoff > 60_000) {
            this.nextRequestAt = Math.max(this.nextRequestAt, performance.now() + backoff);
            throw new BadGatewayException('공공데이터 API 요청 한도 초과 (429), 재시도 대기 시간 초과');
          }
        }
      } catch (error) {
        if (budget?.signal.aborted) throw new CollectionBudgetExhausted('time limit');
        if (error instanceof HttpException) throw error;
        // 원본 예외에는 인증키가 포함된 요청 주소가 노출될 수 있다.
        if (attempt === 3) {
          if (error instanceof Error && error.name === 'TimeoutError') {
            throw new GatewayTimeoutException('공공데이터 API 응답 시간이 초과되었습니다.');
          }
          throw new BadGatewayException('공공데이터 API 연결에 실패했습니다.');
        }
      }
      // 지수 백오프와 공통 간격 중 더 늦은 시점에만 같은 요청을 재시도한다.
      this.nextRequestAt = Math.max(this.nextRequestAt, performance.now() + backoff);
    }
  }

  private validateJson(body: string, key: string): string {
    let normalized: string;
    try { normalized = JSON.stringify(JSON.parse(body)); }
    catch { throw new BadGatewayException('공공데이터 API가 JSON을 반환하지 않았습니다.'); }

    // 진단 응답에 요청 인증키가 반사되면 본문 전체를 차단한다.
    const encodedKey = new URLSearchParams({ key }).toString().slice(4);
    if (normalized.includes(JSON.stringify(key).slice(1, -1)) ||
        normalized.includes(encodedKey) || normalized.includes(encodeURIComponent(key))) {
      throw new BadGatewayException('공공데이터 API 응답을 안전하게 전달할 수 없습니다.');
    }
    return body;
  }
}
