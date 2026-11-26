import { appendFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, unlinkSync, writeSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';

const labels = {
  'franchise-daily': '프랜차이즈 공통 수집',
  'franchise-detail': '프랜차이즈 상세 수집',
  'story-ai': 'AI 스토리 발행',
};
type Task = keyof typeof labels;
const seoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' });
const apiRoot = resolve(__dirname, '../..');
const isoDate = (value: Date) => value.toISOString().slice(0, 10);
const safeToken = (value: string) => /^[A-Z][A-Z0-9_]{1,70}$/.test(value);
function print(fd: 1 | 2, message: string) {
  try { writeSync(fd, message); } catch { /* 표준 출력이 닫혀도 수집과 저장을 중단하지 않는다. */ }
}

export function cronErrorReason(error: unknown) {
  if (error instanceof Error) {
    const missing = /^Missing database environment variables: (DB_[A-Z]+(?:, DB_[A-Z]+)*)$/.exec(error.message);
    if (missing) return `필수 DB 환경 변수 누락 (${missing[1]})`;
    if (error.message === 'DB_PORT must be a valid TCP port') return 'DB_PORT 형식 오류';
    for (const name of ['FRANCHISE_DAILY_SYNC_ENABLED', 'FRANCHISE_PUBLIC_DATA_SERVICE_KEY']) {
      if (error.message.startsWith(name)) return `${name} 설정 확인 필요`;
    }
    if ('code' in error && typeof error.code === 'string' && safeToken(error.code)
      && /^(?:ER_|ECONN|ENOTFOUND$|ETIMEDOUT$|EAI_AGAIN$)/.test(error.code)) return `DB 또는 연결 오류 (${error.code})`;
  }
  return '실행 오류. DB 연결과 환경 설정을 확인하세요.';
}

export function openCronLog(task: Task, now = () => new Date()) {
  const started = now();
  const day = seoul.format(started).slice(0, 10);
  const id = randomUUID().slice(0, 8);
  let file: string | undefined;
  let folder: string | undefined;
  let finished = false;
  let env: Record<string, string | undefined> = {};
  try { env = parseEnv(readFileSync(join(apiRoot, '.env'), 'utf8')); } catch { /* 기존 런타임 환경으로 계속한다. */ }
  const secrets = Object.entries({ ...env, ...process.env })
    .filter(([key, value]) => value && /password|api.?key|service.?key|token|secret|authorization/i.test(key))
    .map(([, value]) => value!).sort((a, b) => b.length - a.length);
  const write = (message: string) => {
    let safe = message.replace(/[\x00-\x1f\x7f]/g, ' ');
    for (const secret of secrets) safe = safe.split(secret).join('[가림]');
    safe = safe.replace(/(?:Bearer\s+[\w.+/=-]+|(?:password|token|api[_ -]?key|service[_ -]?key|authorization)\s*[:=]\s*[^\s,;]+)/gi, '[가림]');
    const line = `[${seoul.format(now())} KST] [${labels[task]} ${id}] ${safe.slice(0, 1800)}\n`;
    if (file) {
      try { appendFileSync(file, line, { encoding: 'utf8', mode: 0o600 }); }
      catch { file = undefined; print(2, 'Cron 로그 파일에 쓸 수 없어 실행 결과에 출력합니다.\n'); }
    }
    print(1, line);
  };
  try {
    const configured = process.env.CRON_LOG_DIR || env.CRON_LOG_DIR;
    const root = configured || join(homedir(), '.opendamoa', 'cron-logs');
    const unsafe = (path: string) => {
      const fromRepository = relative(resolve(apiRoot, '../..'), path);
      return (!fromRepository || (!isAbsolute(fromRepository) && !/^\.\.(?:[\\/]|$)/.test(fromRepository)))
        || /(?:^|[\\/])(?:hbuilds|public_html|public|\.git)(?:[\\/]|$)/i.test(path);
    };
    if (!isAbsolute(root) || unsafe(resolve(root))) throw Error();
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const canonicalRoot = realpathSync(root);
    if (unsafe(canonicalRoot)) throw Error();
    const directory = join(canonicalRoot, task);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (lstatSync(directory).isSymbolicLink()) throw Error();
    const dailyFile = join(directory, `${day}.log`);
    const existing = lstatSync(dailyFile, { throwIfNoEntry: false });
    if (existing && (!existing.isFile() || existing.nlink !== 1)) throw Error();
    folder = directory;
    file = dailyFile;
  } catch {
    write('비공개 로그 경로를 열 수 없습니다. CRON_LOG_DIR과 쓰기 권한을 확인하세요. Hostinger 실행 결과로 남깁니다.');
  }
  const cleanup = () => {
    if (!folder) return;
    const today = seoul.format(now()).slice(0, 10);
    const cutoff = isoDate(new Date(Date.parse(today) - 4 * 86_400_000));
    try {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const date = entry.name.slice(0, 10);
        if (!entry.isFile() || !/^\d{4}-\d{2}-\d{2}\.log$/.test(entry.name) || date >= cutoff || date === day
          || !Number.isFinite(Date.parse(date)) || isoDate(new Date(date)) !== date) continue;
        try { unlinkSync(join(folder, entry.name)); }
        catch (error) {
          if (!(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')) throw error;
        }
      }
    } catch { write('오래된 로그 정리에 실패했습니다. 보관 폴더 권한을 확인하세요.'); }
  };
  write('실행을 시작합니다.');
  cleanup();
  return {
    write,
    finish(summary: string) {
      if (finished) return;
      finished = true;
      cleanup();
      write(`실행 종료 · ${summary} · 총 ${((now().getTime() - started.getTime()) / 1000).toFixed(1)}초`);
    },
  };
}
