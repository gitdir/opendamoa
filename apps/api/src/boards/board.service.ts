import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, open, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { AccountService } from '../account/account.service';
import { accountToken } from '../account/account.guard';
import { AuthService } from '../admin/auth/auth.service';
import { cookieToken } from '../admin/auth/admin.guard';
import { BoardRepository, type BoardRow } from './board.repository';
import { sanitizeStoryHtml } from './story-html';

type RequestLike = { headers: { cookie?: string } };
type Actor = { admin: boolean; userIdx: number | null };
type Upload = { originalname: string; mimetype: string; size: number; buffer: Buffer };
const codePattern = /^[a-z0-9][a-z0-9-]{0,79}$/;
const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0,max+1) : '';
const duplicate = (error: unknown) => !!error && typeof error === 'object' && 'code' in error && error.code === 'ER_DUP_ENTRY';

export function boardUploadRoot() {
  const configured = process.env.BOARD_UPLOAD_DIR;
  if (configured) { if (!isAbsolute(configured)) throw new Error('게시판 저장소는 절대 경로로 설정하세요.'); return configured; }
  if (process.env.NODE_ENV === 'production') throw new Error('운영 게시판 저장소를 설정하세요.');
  return resolve(__dirname, '../../private/boards');
}
export async function storeBoardImage(root: string, buffer: Buffer, extension: string) {
  await mkdir(root, { recursive: true });
  const name = `${randomBytes(24).toString('hex')}.${extension}`;
  const path = join(root, name);
  const file = await open(path, 'wx', 0o600);
  try {
    await file.writeFile(buffer);
    await file.close();
    return name;
  } catch (error) {
    await file.close().catch(() => {});
    await unlink(path).catch(() => {});
    throw error;
  }
}
export function verifiedUpload(file: Upload) {
  if (!file?.buffer || file.size > 5 * 1024 * 1024 || file.buffer.length !== file.size || file.originalname.length > 255) throw new BadRequestException('첨부파일은 5MB 이하로 선택하세요.');
  if (/[\\/:\x00-\x1f]/.test(file.originalname) || /(?:^|\.)(?:js|mjs|cjs|html?|xhtml|shtml|php\d?|phtml|phar|asp|aspx|jsp|exe|dll|bat|cmd|ps1|sh|com|scr|msi|jar|vbs|hta|svg)(?:\.|$)/i.test(file.originalname)) throw new BadRequestException('안전하지 않은 파일 이름 또는 형식입니다.');
  const extension = file.originalname.split('.').pop()?.toLowerCase();
  if (file.size === 0 && extension !== 'txt') throw new BadRequestException('빈 파일은 TXT만 첨부할 수 있습니다.');
  const validText=(value:Buffer)=>{
    const encoding=value[0]===0xff&&value[1]===0xfe?'utf-16le':value[0]===0xfe&&value[1]===0xff?'utf-16be':null;
    for(const candidate of encoding?[encoding]:['utf-8','euc-kr']){
      try {
        const decoded=new TextDecoder(candidate,{fatal:true}).decode(value);
        if(!/[\u0000-\u0008\u000e-\u001f\u007f]/.test(decoded)) return true;
      } catch { /* 다른 텍스트 인코딩을 검사한다. */ }
    }
    return false;
  };
  const signatures: Record<string,{mime:string;valid:(value:Buffer)=>boolean}> = {
    jpg:{mime:'image/jpeg',valid:b=>b.length>16&&b.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]))&&b.at(-2)===0xff&&b.at(-1)===0xd9},
    jpeg:{mime:'image/jpeg',valid:b=>b.length>16&&b.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff]))&&b.at(-2)===0xff&&b.at(-1)===0xd9},
    png:{mime:'image/png',valid:b=>b.length>24&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.toString('ascii',b.length-8,b.length-4)==='IEND'},
    gif:{mime:'image/gif',valid:b=>b.length>20&&/^GIF8[79]a/.test(b.toString('ascii',0,6))&&b.at(-1)===0x3b},
    webp:{mime:'image/webp',valid:b=>b.length>16&&b.toString('ascii',0,4)==='RIFF'&&b.readUInt32LE(4)+8===b.length&&b.toString('ascii',8,12)==='WEBP'},
    pdf:{mime:'application/pdf',valid:b=>b.length>20&&b.toString('ascii',0,5)==='%PDF-'&&b.toString('ascii',Math.max(0,b.length-1024)).includes('%%EOF')},
    txt:{mime:'text/plain',valid:validText},
    csv:{mime:'text/csv',valid:validText},
    docx:{mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',valid:b=>b.length>30&&b.toString('binary',0,4)==='PK\x03\x04'},
    xlsx:{mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',valid:b=>b.length>30&&b.toString('binary',0,4)==='PK\x03\x04'},
    pptx:{mime:'application/vnd.openxmlformats-officedocument.presentationml.presentation',valid:b=>b.length>30&&b.toString('binary',0,4)==='PK\x03\x04'},
    zip:{mime:'application/zip',valid:b=>b.length>30&&b.toString('binary',0,4)==='PK\x03\x04'},
    mp3:{mime:'audio/mpeg',valid:b=>b.length>16&&(b.toString('ascii',0,3)==='ID3'||(b[0]===0xff&&(b[1]&0xe0)===0xe0))},
    wav:{mime:'audio/wav',valid:b=>b.length>44&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WAVE'},
    mp4:{mime:'video/mp4',valid:b=>b.length>24&&b.toString('ascii',4,8)==='ftyp'},
  };
  const kind = extension && signatures[extension];
  if (!kind || (file.mimetype !== kind.mime && !(extension === 'txt' && file.mimetype === 'application/octet-stream')) || !kind.valid(file.buffer)) throw new BadRequestException('허용되지 않거나 파일 내용과 확장자가 다른 첨부파일입니다.');
  return { extension, mime: kind.mime };
}
const storedFileName = /^[a-f0-9]{48}\.(?:jpg|jpeg|png|gif|webp|pdf|txt|csv|docx|xlsx|pptx|zip|mp3|wav|mp4)$/;

@Injectable()
export class BoardService {
  private lastInlineCleanup=0;
  constructor(private readonly repository: BoardRepository, private readonly accounts: AccountService, private readonly admins: AuthService) {}
  async actor(request: RequestLike, required = false): Promise<Actor> {
    const cookie = request.headers.cookie;
    try { const admin = await this.admins.current(cookieToken(cookie)); return { admin:true, userIdx:await this.repository.userIdx(admin.userCode) }; } catch { /* 일반 회원 세션 확인 */ }
    try { const member = await this.accounts.current(accountToken(cookie)); return { admin:false, userIdx:member.userIdx }; } catch { /* 공개 읽기 */ }
    if (required) throw new UnauthorizedException('로그인이 필요합니다.');
    return { admin:false, userIdx:null };
  }
  async adminBoards(request:RequestLike) { if (!(await this.actor(request,true)).admin) throw new ForbiddenException(); return this.repository.boards(); }
  async saveBoard(request:RequestLike, body:Record<string,unknown>, idx?:number) {
    if (!(await this.actor(request,true)).admin) throw new ForbiddenException();
    const current = idx ? await this.repository.boardByIdx(idx) : null;
    if (idx && !current) throw new NotFoundException('게시판을 찾을 수 없습니다.');
    const code = text(body.code,80), name = text(body.name,150);
    const boardType = body.boardType, statusCode = body.statusCode, readPermission = body.readPermission, writePermission = body.writePermission;
    const postsPerPage = Number(body.postsPerPage), displayOrder = Number(body.displayOrder);
    if (!codePattern.test(code) || code === 'files' || (current && current.code !== code) || !name || name.length > 150 || !['list','gallery'].includes(String(boardType)) || !['active','inactive'].includes(String(statusCode)) || !['public','member'].includes(String(readPermission)) || !['admin','member'].includes(String(writePermission)) || !Number.isInteger(postsPerPage) || postsPerPage < 1 || postsPerPage > 100 || !Number.isSafeInteger(displayOrder) || displayOrder < 0 || displayOrder > 1000000) throw new BadRequestException('게시판 입력값을 확인하세요.');
    try { await this.repository.saveBoard({code,name,boardType,statusCode,readPermission,writePermission,postsPerPage,displayOrder} as Omit<BoardRow,'idx'>,idx); }
    catch (error) { if (duplicate(error)) throw new ConflictException('이미 사용 중인 게시판 주소 코드입니다.'); throw error; }
    return this.repository.boards();
  }
  async board(code:string, request:RequestLike) {
    if (!codePattern.test(code)) throw new NotFoundException();
    const board = await this.repository.board(code), actor = await this.actor(request);
    if (!board || (board.statusCode !== 'active' && !actor.admin)) throw new NotFoundException('게시판을 찾을 수 없습니다.');
    if (board.readPermission === 'member' && !actor.userIdx && !actor.admin) throw new UnauthorizedException('읽기 권한이 없습니다.');
    return { board, actor, canWrite:actor.admin || (board.writePermission === 'member' && !!actor.userIdx) };
  }
  latestPublicStories() { return this.repository.latestPublicStories(); }

  async list(code:string, request:RequestLike, pageInput:unknown, queryInput:unknown) {
    const {board,actor,canWrite} = await this.board(code,request);
    const page = Number(pageInput ?? 1), query = text(queryInput,100);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || query.length > 100) throw new BadRequestException('검색 또는 페이지 입력값을 확인하세요.');
    const result = await this.repository.list(board.idx,query,page,board.postsPerPage,actor.admin);
    return { board, canWrite, isAdmin:actor.admin, ...result, items:result.items.map(({body,authorUserIdx,...item})=>item) };
  }
  async post(code:string, idx:number, request:RequestLike, countView = true) {
    const {board,actor,canWrite} = await this.board(code,request);
    const post = await this.repository.post(board.idx,idx);
    if (!post || (post.statusCode !== 'published' && !actor.admin && actor.userIdx !== post.authorUserIdx)) throw new NotFoundException('게시글을 찾을 수 없습니다.');
    if (countView && post.statusCode === 'published') await this.repository.view(idx);
    const files = (await this.repository.attachments(idx)).map(({storedName,...item}) => ({...item,url:`/boards/files/${item.idx}`}));
    const thumbnailFile = board.code === 'story' ? files.find(item => item.isThumbnail) ?? null : null;
    const attachments = files.filter(item => !item.isThumbnail);
    const {authorUserIdx,...publicPost}=post;
    return {board,post:{...publicPost,views:post.views+(countView ? 1 : 0)},attachments,thumbnailFile,canWrite,isAdmin:actor.admin,canEdit:actor.admin || actor.userIdx === post.authorUserIdx,previous:await this.repository.adjacent(board.idx,idx,'previous'),next:await this.repository.adjacent(board.idx,idx,'next')};
  }
  async savePost(code:string, request:RequestLike, body:Record<string,unknown>, idx?:number) {
    const {board,actor,canWrite} = await this.board(code,request);
    const current = idx ? await this.repository.post(board.idx,idx) : null;
    if (idx && !current) throw new NotFoundException();
    if (!actor.userIdx || (!current && !canWrite)) throw new ForbiddenException('글쓰기 권한이 없습니다.');
    if (current && !actor.admin && current.authorUserIdx !== actor.userIdx) throw new ForbiddenException('본인 글만 수정할 수 있습니다.');
    const title = text(body.title,200), bodyText = typeof body.body === 'string' ? body.body : '';
    if (!title || title.length > 200 || !bodyText.trim() || bodyText.length > 50000 || Buffer.byteLength(bodyText,'utf8') > 60000) throw new BadRequestException('제목과 본문을 확인하세요.');
    if (!actor.admin && (body.isNotice || body.statusCode === 'hidden')) throw new ForbiddenException('공지와 숨김은 관리자만 설정할 수 있습니다.');
    const statusCode = actor.admin ? body.statusCode === 'hidden' ? 'hidden' : 'published' : current?.statusCode ?? 'published';
    const rich = board.code === 'story' ? sanitizeStoryHtml(bodyText) : null;
    if (rich) await this.validateInlineImages(rich.imageIds,board.idx,idx ?? null,actor);
    const postIdx = await this.repository.savePost({boardIdx:board.idx,authorUserIdx:current?.authorUserIdx ?? actor.userIdx,title,body:rich?.html ?? bodyText,bodyFormat:rich ? 'html' : 'text',statusCode,isNotice:actor.admin ? body.isNotice === true ? 1 : 0 : current?.isNotice ?? 0},idx);
    if (rich?.imageIds.length) await this.repository.linkInlineImages(rich.imageIds,board.idx,postIdx,actor.userIdx,actor.admin);
    if (rich && idx) {
      const removed=await this.repository.pruneInlineImages(postIdx,rich.imageIds);
      for (const image of removed) if (storedFileName.test(image.storedName)) await unlink(join(boardUploadRoot(),image.storedName)).catch(()=>{});
    }
    return { idx:postIdx };
  }
  private async validateInlineImages(ids:number[],boardIdx:number,postIdx:number|null,actor:Actor) {
    for (const id of ids) {
      const image=await this.repository.inlineImage(id);
      if (!image || image.boardIdx !== boardIdx || (image.postIdx !== null && image.postIdx !== postIdx) || (image.postIdx === null && image.authorUserIdx !== actor.userIdx && !actor.admin)) throw new BadRequestException('본문 이미지의 접근 권한을 확인해 주세요.');
    }
  }
  async uploadInlineImage(code:string,request:RequestLike,file:Upload) {
    const {board,actor,canWrite}=await this.board(code,request);
    if (board.code !== 'story' || !actor.userIdx || !canWrite) throw new ForbiddenException('이미지 등록 권한이 없습니다.');
    const kind=verifiedUpload(file);
    if (!['image/jpeg','image/png','image/webp'].includes(kind.mime)) throw new BadRequestException('JPG, PNG, WEBP 이미지만 사용할 수 있습니다.');
    if (Date.now()-this.lastInlineCleanup > 60*60*1000) {
      this.lastInlineCleanup=Date.now();
      const expired=await this.repository.removeExpiredInlineImages();
      for (const item of expired) if (storedFileName.test(item.storedName)) await unlink(join(boardUploadRoot(),item.storedName)).catch(()=>{});
    }
    const root=boardUploadRoot(), stored=`${randomBytes(24).toString('hex')}.${kind.extension}`;
    await mkdir(root,{recursive:true});
    await writeFile(join(root,stored),file.buffer,{flag:'wx',mode:0o600});
    try {
      const id=await this.repository.addInlineImage(board.idx,actor.userIdx,stored,file.originalname.replace(/[\\/\u0000-\u001f]/g,'_'),kind.mime,file.size);
      return { result:[{ url:`/boards/inline/${id}`, name:file.originalname, size:file.size }] };
    } catch(error) { await unlink(join(root,stored)).catch(()=>{}); throw error; }
  }
  async inlineImage(id:number,request:RequestLike) {
    const image=await this.repository.inlineImage(id), actor=await this.actor(request);
    if (!image || !storedFileName.test(image.storedName) || !['image/jpeg','image/png','image/webp'].includes(image.mimeType)) throw new NotFoundException();
    const publicVisible=image.postIdx !== null && image.statusCode === 'published' && image.boardStatus === 'active' && (image.readPermission === 'public' || !!actor.userIdx || actor.admin);
    if (!publicVisible && !actor.admin && image.authorUserIdx !== actor.userIdx) throw new NotFoundException();
    const data=await readFile(join(boardUploadRoot(),image.storedName)).catch(() => { throw new NotFoundException(); });
    return { image,data };
  }
  async removePost(code:string, idx:number, request:RequestLike) {
    const {board,actor} = await this.board(code,request), post = await this.repository.post(board.idx,idx);
    if (!post) throw new NotFoundException();
    if (!actor.admin && (board.code === 'story' || actor.userIdx !== post.authorUserIdx)) throw new ForbiddenException();
    const root = boardUploadRoot(), attachments = await this.repository.attachments(idx);
    const inline=await this.repository.deletePost(idx);
    for (const file of attachments) if (storedFileName.test(file.storedName)) await unlink(join(root,file.storedName)).catch(()=>{});
    for (const image of inline) if (storedFileName.test(image.storedName)) await unlink(join(root,image.storedName)).catch(()=>{});
    return {status:'ok'};
  }
  async upload(code:string, idx:number, request:RequestLike, files:Upload[], removeIdsRaw?:string) {
    const {board,actor} = await this.board(code,request), post = await this.repository.post(board.idx,idx);
    if (!post) throw new NotFoundException();
    if (!actor.admin && actor.userIdx !== post.authorUserIdx) throw new ForbiddenException();
    const existing=await this.repository.attachments(idx);
    let removeIds:number[]=[];
    if (removeIdsRaw) {
      if (board.code !== 'story') throw new BadRequestException('잘못된 삭제 요청입니다.');
      try { const parsed:unknown=JSON.parse(removeIdsRaw); if (!Array.isArray(parsed) || parsed.length>5 || parsed.some(value=>!Number.isSafeInteger(value)||value<1)) throw Error(); removeIds=parsed as number[]; } catch { throw new BadRequestException('첨부파일 삭제 요청을 확인하세요.'); }
      if (new Set(removeIds).size!==removeIds.length || removeIds.some(id=>!existing.some(item=>item.idx===id&&!item.isThumbnail))) throw new BadRequestException('삭제할 첨부파일을 확인하세요.');
    }
    const incoming=files??[],limit=board.code === 'story' ? 5 : 10;
    if ((!incoming.length&&!removeIds.length) || incoming.length>5 || existing.filter(item => !item.isThumbnail&&!removeIds.includes(item.idx)).length+incoming.length > limit) throw new BadRequestException(`첨부파일은 글마다 최대 ${limit}개입니다.`);
    const checked = incoming.map(file => ({ file, kind:verifiedUpload(file) }));
    const root = boardUploadRoot(); await mkdir(root,{recursive:true});
    const added: {idx:number;stored:string}[] = [];
    try {
      for (const {file,kind} of checked) {
        const stored = `${randomBytes(24).toString('hex')}.${kind.extension}`;
        await writeFile(join(root,stored),file.buffer,{flag:'wx',mode:0o600});
        try { const fileIdx = await this.repository.addAttachment(idx,stored,file.originalname.replace(/[\\/\u0000-\u001f]/g,'_'),kind.mime,file.size); added.push({idx:fileIdx,stored}); }
        catch (error) { await unlink(join(root,stored)).catch(()=>{}); throw error; }
      }
    } catch (error) {
      for (const file of added) { await this.repository.removeAttachment(file.idx).catch(()=>{}); await unlink(join(root,file.stored)).catch(()=>{}); }
      throw error;
    }
    for (const id of removeIds) {
      const old=existing.find(item=>item.idx===id)!;
      await this.repository.removeAttachment(id);
      if (storedFileName.test(old.storedName)) await unlink(join(root,old.storedName)).catch(()=>{});
    }
    return this.post(code,idx,request,false);
  }
  async uploadThumbnail(code:string, idx:number, request:RequestLike, file:Upload) {
    const {board,actor}=await this.board(code,request), post=await this.repository.post(board.idx,idx);
    if (board.code !== 'story' || !post) throw new NotFoundException();
    if (!actor.admin && actor.userIdx !== post.authorUserIdx) throw new ForbiddenException();
    const kind=verifiedUpload(file);
    if (!['image/jpeg','image/png','image/webp'].includes(kind.mime)) throw new BadRequestException('썸네일은 JPG, PNG, WEBP 이미지만 등록할 수 있습니다.');
    const previous=(await this.repository.attachments(idx)).find(item => item.isThumbnail);
    const root=boardUploadRoot(), stored=await storeBoardImage(root,file.buffer,kind.extension);
    let fileIdx:number;
    try {
      fileIdx=await this.repository.addAttachment(idx,stored,file.originalname.replace(/[\\/\u0000-\u001f]/g,'_'),kind.mime,file.size);
      await this.repository.setThumbnail(idx,fileIdx);
    } catch(error) { await unlink(join(root,stored)).catch(()=>{}); throw error; }
    if (previous) await this.removeFile(code,idx,previous.idx,request);
    return this.post(code,idx,request,false);
  }
  async file(idx:number, request:RequestLike) {
    const attachment = await this.repository.attachment(idx), actor = await this.actor(request);
    if (!attachment || !storedFileName.test(attachment.storedName) || (attachment.boardStatus !== 'active' && !actor.admin) || (attachment.statusCode !== 'published' && !actor.admin) || (attachment.readPermission === 'member' && !actor.userIdx && !actor.admin)) throw new NotFoundException();
    try { return { attachment, data:await readFile(join(boardUploadRoot(),attachment.storedName)) }; }
    catch { throw new NotFoundException('첨부파일을 찾을 수 없습니다.'); }
  }
  async removeFile(code:string, postIdx:number, fileIdx:number, request:RequestLike) {
    const {board,actor} = await this.board(code,request), post = await this.repository.post(board.idx,postIdx), file = await this.repository.attachment(fileIdx);
    if (!post || !file || file.postIdx !== postIdx || !storedFileName.test(file.storedName)) throw new NotFoundException();
    if (!actor.admin && actor.userIdx !== post.authorUserIdx) throw new ForbiddenException();
    await this.repository.removeAttachment(fileIdx);
    await unlink(join(boardUploadRoot(),file.storedName)).catch(()=>{});
    return {status:'ok'};
  }
}
