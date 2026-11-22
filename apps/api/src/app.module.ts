import { Controller, Get, Module, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { join } from 'node:path';
import { validateEnvironment } from './config/database-env';
import { DatabaseModule } from './database/database.module';
import { DatabaseService } from './database/database.service';
import { BusinessModule } from './businesses/business.module';
import { CategoryModule } from './categories/category.module';
import { AdminModule } from './admin/admin.module';
import { ManagementModule } from './management/management.module';
import { BoardModule } from './boards/board.module';
import { SitemapModule } from './sitemap/sitemap.module';
import { FranchiseSyncModule } from './cron/franchise/franchise-sync.module';
import { FranchiseListingModule } from './franchise/franchise.module';

@Controller('health')
class HealthController {
  constructor(private readonly database: DatabaseService, private readonly config: ConfigService) {}

  @Get()
  check() { return { status: 'ok' }; }

  @Get('db')
  async checkDatabase() {
    if (this.config.get('NODE_ENV') === 'production') throw new NotFoundException();
    // 개발용 점검 응답에는 SQL 오류나 연결 설정을 포함하지 않는다.
    try { await this.database.ping(); return { status: 'ok' }; }
    catch { throw new ServiceUnavailableException({ status: 'unavailable' }); }
  }
}

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: join(__dirname, '../.env'), validate: validateEnvironment }), DatabaseModule, BusinessModule, CategoryModule, AdminModule, ManagementModule, BoardModule, SitemapModule, FranchiseSyncModule, FranchiseListingModule],
  controllers: [HealthController],
})
export class AppModule {}
