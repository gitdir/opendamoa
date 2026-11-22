import { Module } from '@nestjs/common';
import { FranchiseCollectorService } from './franchise-collector.service';
import { PublicDataClient } from './public-data.client';

@Module({
  providers: [PublicDataClient, FranchiseCollectorService],
  exports: [FranchiseCollectorService],
})
export class FranchiseCollectionModule {}
