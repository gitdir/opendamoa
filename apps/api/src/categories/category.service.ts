import { Injectable } from '@nestjs/common';
import { CategoryRepository } from './category.repository';

@Injectable()
export class CategoryService {
  constructor(private readonly repository: CategoryRepository) {}
  list() { return this.repository.list(); }
  menus() { return this.repository.menus(); }
  forRegistration() { return this.repository.forRegistration(); }
}
