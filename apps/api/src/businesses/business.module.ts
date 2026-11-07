import { Module } from '@nestjs/common';
import { BusinessController } from './business.controller';
import { BusinessRepository } from './business.repository';
import { BusinessService } from './business.service';
import { BusinessEventRepository } from './business-event.repository';
import { BusinessEventService } from './business-event.service';

@Module({ controllers: [BusinessController], providers: [BusinessService, BusinessRepository, BusinessEventService, BusinessEventRepository] })
export class BusinessModule {}
