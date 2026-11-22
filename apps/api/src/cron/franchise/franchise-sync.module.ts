import { BeforeApplicationShutdown, Injectable, Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FranchiseCollectionModule } from './franchise-collection.module';
import { FranchiseRefreshService } from './franchise-refresh.service';
import { FranchiseImportRepository } from './persistence/import-repository';
import { bulkDatasets, FranchiseImportService } from './persistence/import-service';

const seoulClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
});

export function franchiseScheduleDate(now: Date): string | null {
  const parts = Object.fromEntries(seoulClock.formatToParts(now).map(part => [part.type, part.value]));
  return Number(parts.hour) >= 4 ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

@Injectable()
class FranchiseSyncWorker implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger(FranchiseSyncWorker.name);
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  private completedDate?: string;

  constructor(private readonly config: ConfigService, private readonly imports: FranchiseImportService,
    private readonly refresh: FranchiseRefreshService) {}

  onApplicationBootstrap() {
    if (this.config.get('FRANCHISE_DAILY_SYNC_ENABLED') !== 'true' &&
        this.config.get('FRANCHISE_REFRESH_WORKER_ENABLED') !== 'true') return;
    this.timer = setInterval(() => {
      if (this.active) return;
      this.active = this.tick().catch(() => this.logger.error('가맹 동기화 작업 또는 DB 상태 확인 실패'))
        .finally(() => { this.active = undefined; });
    }, 30_000);
    this.timer.unref();
  }

  private async tick() {
    const date = franchiseScheduleDate(new Date());
    if (date && this.completedDate !== date && this.config.get('FRANCHISE_DAILY_SYNC_ENABLED') === 'true') {
      let busy = false;
      for (const dataset of bulkDatasets) {
        const result = await this.imports.runDaily(dataset, date);
        if (result === undefined) busy = true;
      }
      if (!busy) this.completedDate = date;
    }
    if (this.config.get('FRANCHISE_REFRESH_WORKER_ENABLED') === 'true') await this.refresh.workOne();
  }

  async beforeApplicationShutdown() {
    clearInterval(this.timer);
    await this.active;
  }
}

@Module({
  imports: [FranchiseCollectionModule],
  providers: [FranchiseImportRepository, FranchiseImportService, FranchiseRefreshService, FranchiseSyncWorker],
  exports: [FranchiseRefreshService],
})
export class FranchiseSyncModule {}
