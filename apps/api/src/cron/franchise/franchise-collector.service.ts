import { BadRequestException, Injectable } from '@nestjs/common';
import { FranchiseEndpoint, franchiseEndpoints } from './franchise-endpoints';
import { PublicDataClient } from './public-data.client';

type Query = Record<string, unknown>;
export type FranchiseDataset = keyof typeof franchiseEndpoints;

function queryString(query: Query, name: string, defaultValue?: string): string {
  const value = query[name] ?? defaultValue;
  if (value === undefined || (typeof value === 'string' && !value.trim())) {
    throw new BadRequestException(`필수 쿼리 매개변수 누락 (${name})`);
  }
  if (typeof value !== 'string') throw new BadRequestException(`단일 값만 입력할 수 있습니다 (${name})`);
  return value.trim();
}

@Injectable()
export class FranchiseCollectorService {
  constructor(private readonly client: PublicDataClient) {}

  collect(dataset: FranchiseDataset, query: Query) {
    const endpoint: FranchiseEndpoint = franchiseEndpoints[dataset];
    const year = queryString(query, endpoint.year, endpoint.defaultYear);
    if (!/^[1-9]\d{3}$/.test(year)) {
      throw new BadRequestException(`기준연도는 네 자리 숫자로 입력하세요 (${endpoint.year})`);
    }
    // 공식 명세에서 확인된 필드만 전송한다. 브라우저의 인증키나 결과 형식 입력은 사용하지 않는다.
    const parameters: Record<string, string> = { [endpoint.year]: year };
    if (endpoint.requiredId) {
      parameters[endpoint.requiredId] = queryString(query, endpoint.requiredId);
    }
    return this.client.get(endpoint.path, parameters, query);
  }
}
