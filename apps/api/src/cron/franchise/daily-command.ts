import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { validateEnvironment } from '../../config/database-env';
import { DatabaseModule } from '../../database/database.module';
import { FranchiseCollectionModule } from './franchise-collection.module';
import { franchiseScheduleDate } from './franchise-sync.module';
import { FranchiseImportRepository } from './persistence/import-repository';
import { bulkDatasets, FranchiseImportService } from './persistence/import-service';

async function main(): Promise<void> {
  if (process.argv.slice(2).join(' ') !== '--run') {
    console.error('사용법: node daily-command.js --run');
    process.exitCode = 1;
    return;
  }
  const date = franchiseScheduleDate(new Date());
  if (!date) {
    console.log('서울 시간 04:00 이전이므로 일일 수집을 건너뜁니다.');
    return;
  }

  // 수집 서비스만 등록해 HTTP 리스너와 상시 워커를 시작하지 않는다.
  @Module({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        envFilePath: join(__dirname, '../../../.env'),
        validate: env => {
          validateEnvironment(env);
          if (env.FRANCHISE_DAILY_SYNC_ENABLED === 'true') {
            throw new Error('Cron 사용 시 API의 FRANCHISE_DAILY_SYNC_ENABLED를 false로 설정하세요.');
          }
          if (!String(env.FRANCHISE_PUBLIC_DATA_SERVICE_KEY ?? '').trim()) {
            throw new Error('FRANCHISE_PUBLIC_DATA_SERVICE_KEY가 필요합니다.');
          }
          return env;
        },
      }),
      DatabaseModule,
      FranchiseCollectionModule,
    ],
    providers: [FranchiseImportRepository, FranchiseImportService],
  })
  class FranchiseDailyCommandModule {}

  const app = await NestFactory.createApplicationContext(FranchiseDailyCommandModule, { abortOnError: false });
  try {
    const imports = app.get(FranchiseImportService);
    for (const dataset of bulkDatasets) {
      const result = await imports.runDaily(dataset, date);
      const status = typeof result === 'string' ? result : result?.status ?? 'busy';
      console.log(JSON.stringify({ dataset, date, status }));
      if (status === 'busy' || status === 'failed') process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error('일일 수집 실행 실패. DB 연결과 환경 설정을 확인하세요.');
  process.exitCode = 1;
});
