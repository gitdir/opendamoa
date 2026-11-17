import { Controller, Get, Param, Query } from '@nestjs/common';
import { PublicPortfolioService } from './public-portfolio.service';

@Controller('portfolios')
export class PublicPortfolioController {
  constructor(private readonly portfolios:PublicPortfolioService) {}
  @Get('filters') filters(@Query('category') category?:string) { return this.portfolios.filters(category); }
  @Get() list(@Query() query:Record<string,unknown>) { return this.portfolios.list(query); }
  @Get('business/:code/gallery') businessGallery(@Param('code') code:string,@Query('category') category?:string) { return this.portfolios.businessGallery(code,category); }
  @Get(':code/related') related(@Param('code') code:string,@Query('category') category?:string) { return this.portfolios.related(code,category); }
  @Get(':code') detail(@Param('code') code:string,@Query('category') category?:string) { return this.portfolios.detail(code,category); }
}
