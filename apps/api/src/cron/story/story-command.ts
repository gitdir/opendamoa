import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { validateEnvironment } from '../../config/database-env';
import { DatabaseModule } from '../../database/database.module';
import { DatabaseService } from '../../database/database.service';
import { publishDailyStory, seoulDate } from './story-publication';
import { StoryGemini } from './story-gemini';
import { cronErrorReason, openCronLog } from '../cron-file-logger';

const log = openCronLog('story-ai');
let summary = '완료';

async function main() {
  const args = process.argv.slice(2).join(' ');
  if (args === '--dry-run') {
    summary = `모의 실행 · ${seoulDate()} · DB와 외부 API 미호출`;
    return;
  }
  if (args !== '--run') {
    summary = '인자 오류. 사용법은 node story-command.js --run 또는 --dry-run';
    process.exitCode = 2;
    return;
  }

  // 독립 Cron 컨텍스트에는 HTTP 서버나 상시 스케줄러를 등록하지 않는다.
  @Module({ imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: join(__dirname, '../../../.env'), validate: validateEnvironment }),
    DatabaseModule,
  ] })
  class StoryCronModule {}

  const app = await NestFactory.createApplicationContext(StoryCronModule, { abortOnError: false, logger: false });
  try {
    const status = await publishDailyStory(app.get(DatabaseService).db, new StoryGemini(undefined, log.write), undefined, log.write);
    summary = status === 'published' ? '성공 · 발행 1건' : '건너뜀 · 발행 0건';
  } finally {
    await app.close();
  }
}

void main().catch(error => {
  summary = `실패 · ${cronErrorReason(error)}`;
  process.exitCode = 1;
}).finally(() => log.finish(summary));
