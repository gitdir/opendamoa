import { Controller, Get } from '@nestjs/common';
import { CategoryService } from './category.service';

@Controller('categories')
export class CategoryController {
  constructor(private readonly service: CategoryService) {}
  @Get()
  list() { return this.service.list(); }
  @Get('menus')
  menus() { return this.service.menus(); }
  @Get('registration')
  forRegistration() { return this.service.forRegistration(); }
}
