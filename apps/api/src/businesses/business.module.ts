import { Module } from '@nestjs/common';
import { BusinessController } from './business.controller';
import { BusinessRepository } from './business.repository';
import { BusinessService } from './business.service';
import { BusinessEventRepository } from './business-event.repository';
import { BusinessEventService } from './business-event.service';
import { RegionRepository } from '../regions/region.repository';
import { PublicPortfolioController } from './public-portfolio.controller';
import { PublicPortfolioRepository } from './public-portfolio.repository';
import { PublicPortfolioService } from './public-portfolio.service';
import { PortfolioStyleRepository } from '../portfolio-styles/portfolio-style.repository';

@Module({ controllers: [BusinessController, PublicPortfolioController], providers: [BusinessService, BusinessRepository, BusinessEventService, BusinessEventRepository, RegionRepository, PublicPortfolioRepository, PublicPortfolioService, PortfolioStyleRepository] })
export class BusinessModule {}
