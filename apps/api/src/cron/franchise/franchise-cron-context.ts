import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { validateEnvironment } from '../../config/database-env';
import { DatabaseModule } from '../../database/database.module';
import { FranchiseCollectionModule } from './franchise-collection.module';
import { FranchiseImportRepository } from './persistence/import-repository';
import { FranchiseImportService } from './persistence/import-service';

import { FranchiseRefreshService } from './franchise-refresh.service';

export function createFranchiseCronContext() {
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
    providers: [FranchiseImportRepository, FranchiseImportService, FranchiseRefreshService],
  })
  class FranchiseCronCommandModule {}

  return NestFactory.createApplicationContext(FranchiseCronCommandModule, { abortOnError: false, logger: false });
}
