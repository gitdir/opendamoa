import { Body, Controller, Delete, Get, Header, Param, ParseIntPipe, Post, Put, Query, Req, Res, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { assertTrustedOrigin } from '../admin/auth/admin.guard';
import { BoardService } from './board.service';

type RequestLike = { method: string; headers: {cookie?: string;origin?:string;host?:string} };
type ResponseLike = { setHeader:(name:string,value:string)=>void; end:(data:Buffer)=>void };
type Upload = {originalname:string;mimetype:string;size:number;buffer:Buffer};

@Controller('boards/files')
export class BoardFileController {
  constructor(private readonly service:BoardService) {}
  @Get(':idx') async file(@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike,@Res() response:ResponseLike) {
    const {attachment,data} = await this.service.file(idx,request);
    response.setHeader('Content-Type',attachment.mimeType);
    response.setHeader('Cache-Control','private, no-store');
    response.setHeader('X-Content-Type-Options','nosniff');
    response.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");
    response.setHeader('Content-Disposition',`${attachment.mimeType.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`);
    response.end(data);
  }
}

@Controller('boards/inline')
export class BoardInlineImageController {
  constructor(private readonly service:BoardService) {}
  @Get(':idx') async image(@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike,@Res() response:ResponseLike) {
    const {image,data}=await this.service.inlineImage(idx,request);
    response.setHeader('Content-Type',image.mimeType);
    response.setHeader('Cache-Control','private, no-store');
    response.setHeader('X-Content-Type-Options','nosniff');
    response.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");
    response.end(data);
  }
}

@Controller('admin/boards')
export class AdminBoardController {
  constructor(private readonly service:BoardService) {}
  @Get() @Header('Cache-Control','private, no-store') list(@Req() request:RequestLike) { return this.service.adminBoards(request); }
  @Post() create(@Req() request:RequestLike,@Body() body:Record<string,unknown>) { assertTrustedOrigin(request); return this.service.saveBoard(request,body ?? {}); }
  @Put(':idx') update(@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike,@Body() body:Record<string,unknown>) { assertTrustedOrigin(request); return this.service.saveBoard(request,body ?? {},idx); }
}

@Controller('boards')
export class BoardController {
  constructor(private readonly service:BoardService) {}
  @Get('story/latest') @Header('Cache-Control', 'no-store')
  latestPublicStories() { return this.service.latestPublicStories(); }
  @Get(':code') @Header('Cache-Control','private, no-store') list(@Param('code') code:string,@Req() request:RequestLike,@Query('page') page?:string,@Query('q') query?:string) { return this.service.list(code,request,page,query); }
  @Get(':code/:idx') @Header('Cache-Control','private, no-store') post(@Param('code') code:string,@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike,@Query('count') count?:string) { return this.service.post(code,idx,request,count!=='0'); }
  @Post(':code') create(@Param('code') code:string,@Req() request:RequestLike,@Body() body:Record<string,unknown>) { assertTrustedOrigin(request); return this.service.savePost(code,request,body ?? {}); }
  @Put(':code/:idx') update(@Param('code') code:string,@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike,@Body() body:Record<string,unknown>) { assertTrustedOrigin(request); return this.service.savePost(code,request,body ?? {},idx); }
  @Delete(':code/:idx') remove(@Param('code') code:string,@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike) { assertTrustedOrigin(request); return this.service.removePost(code,idx,request); }
  @Post(':code/inline-images') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*1024*1024,files:1}})) uploadInlineImage(@Param('code') code:string,@Req() request:RequestLike,@UploadedFile() file:Upload) { assertTrustedOrigin(request); return this.service.uploadInlineImage(code,request,file); }
  @Post(':code/:idx/thumbnail') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:5*1024*1024,files:1}})) uploadThumbnail(@Param('code') code:string,@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike,@UploadedFile() file:Upload) { assertTrustedOrigin(request); return this.service.uploadThumbnail(code,idx,request,file); }
  @Post(':code/:idx/attachments') @UseInterceptors(FilesInterceptor('files',5,{limits:{fileSize:5*1024*1024,files:5}})) upload(@Param('code') code:string,@Param('idx',ParseIntPipe) idx:number,@Req() request:RequestLike,@UploadedFiles() files:Upload[],@Body('removeIds') removeIds?:string) { assertTrustedOrigin(request); return this.service.upload(code,idx,request,files,removeIds); }
  @Delete(':code/:idx/attachments/:fileIdx') removeFile(@Param('code') code:string,@Param('idx',ParseIntPipe) idx:number,@Param('fileIdx',ParseIntPipe) fileIdx:number,@Req() request:RequestLike) { assertTrustedOrigin(request); return this.service.removeFile(code,idx,fileIdx,request); }
}
