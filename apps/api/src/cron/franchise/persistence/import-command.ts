import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { validateEnvironment } from '../../../config/database-env';
import { DatabaseModule } from '../../../database/database.module';
import type { FranchiseDataset } from '../franchise-collector.service';
import { franchiseEndpoints } from '../franchise-endpoints';
import { FranchiseCollectionModule } from '../franchise-collection.module';
import { FranchiseImportError } from './import-records';
import { FranchiseImportRepository } from './import-repository';
import { FranchiseImportService } from './import-service';

async function main(): Promise<void> {
  const [dataset, year, ...ids] = process.argv.slice(2);
  if (!dataset || !Object.hasOwn(franchiseEndpoints, dataset) || !year) {
    throw new FranchiseImportError('사용법: npm run franchise:import -- <수집기> <기준연도> [관리번호 ...]');
  }

  @Module({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        envFilePath: join(__dirname, '../../../../.env'),
        validate: env => {
          validateEnvironment(env);
          // 수동 실행은 프로젝트의 로컬 DB만 허용하고 운영 실행은 별도 단계에서 구성한다.
          if (env.NODE_ENV === 'production' || env.DB_HOST !== '127.0.0.1' ||
              Number(env.DB_PORT) !== 3306 || env.DB_NAME !== 'opendamoa') {
            throw new FranchiseImportError('로컬 127.0.0.1:3306/opendamoa에서만 실행 가능');
          }
          return env;
        },
      }),
      DatabaseModule,
      FranchiseCollectionModule,
    ],
    providers: [FranchiseImportService, FranchiseImportRepository],
  })
  class FranchiseImportCommandModule {}

  const app = await NestFactory.createApplicationContext(FranchiseImportCommandModule, { logger: false, abortOnError: false });
  try {
    const result = await app.get(FranchiseImportService).run(dataset as FranchiseDataset, year, ids);
    console.log(JSON.stringify(result));
    if (result.status !== 'success') process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main().catch(error => {
  console.error(error instanceof FranchiseImportError ? error.message : '가져오기 실행 실패. 로컬 DB 설정과 SQL 패치를 확인하세요.');
  process.exitCode = 1;
});
