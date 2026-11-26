import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { validateEnvironment } from '../../config/database-env';
import { DatabaseModule } from '../../database/database.module';
import { DatabaseService } from '../../database/database.service';
import { publishDailyStory, seoulDate } from './story-publication';

async function main() {
  const args = process.argv.slice(2).join(' ');
  if (args === '--dry-run') {
    console.log(JSON.stringify({ status: 'dry-run', date: seoulDate() }));
    return;
  }
  if (args !== '--run') {
    console.error('사용법: node story-command.js --run 또는 --dry-run');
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
    await publishDailyStory(app.get(DatabaseService).db);
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error('스토리 생성 작업이 실패했습니다. 단계별 로그와 환경 설정을 확인하세요.');
  process.exitCode = 1;
});
