import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { UploadedFiles } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { AdminBusinessService } from './admin-business.service';
import type { BusinessImageFile } from '../../management/business-image-storage';

@UseGuards(AdminGuard)
@Controller('admin/businesses')
export class AdminBusinessController {
  constructor(private readonly service: AdminBusinessService) {}
  @Get()
  list() { return this.service.list(); }
  @Get('cards')
  cards(@Query() query: Record<string, unknown>) { return this.service.cards(query); }
  @Get('search') search(@Query('q') keyword: string) { return this.service.searchNames(keyword); }
  @Get(':idx')
  detail(@Param('idx', ParseIntPipe) idx: number) { return this.service.detail(idx); }
  @Get(':idx/image')
  async image(@Param('idx', ParseIntPipe) idx: number, @Res({ passthrough:true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.service.image(idx);
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(file.buffer, { type:file.mime });
  }
  @Post(':idx/image') @UseInterceptors(FileInterceptor('image', { limits:{ fileSize:5 * 1024 * 1024, files:1 } }))
  uploadImage(@Param('idx', ParseIntPipe) idx: number, @UploadedFile() file?: BusinessImageFile) { return this.service.uploadImage(idx, file); }
  @Get(':idx/images/preview')
  async imagePreview(@Param('idx', ParseIntPipe) idx: number, @Query('url') url: string, @Res({ passthrough:true }) response: { setHeader: (name: string, value: string) => void }) {
    const file = await this.service.imagePreview(idx, url);
    response.setHeader('Cache-Control', 'private, no-store'); response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(file.buffer, { type:file.mime });
  }
  @Put(':idx/images') @UseInterceptors(FilesInterceptor('images', 5, { limits:{ fileSize:5 * 1024 * 1024, files:5 } }))
  saveImages(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>, @UploadedFiles() files: BusinessImageFile[] = []) { return this.service.saveImages(idx, body, files); }
  @Post()
  create(@Body() body: Record<string, unknown>) { return this.service.create(body ?? {}); }
  @Put(':idx')
  update(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.update(idx, body ?? {}); }
  @Put(':idx/publication')
  publication(@Param('idx', ParseIntPipe) idx: number, @Body() body: Record<string, unknown>) { return this.service.setPublication(idx, body ?? {}); }
}
