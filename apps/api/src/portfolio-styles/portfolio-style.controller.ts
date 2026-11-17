import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../admin/auth/admin.guard';
import { PortfolioStyleRepository } from './portfolio-style.repository';

const name=(value:unknown)=>{if(typeof value!=='string'||!value.trim()||value.trim().length>100)throw new BadRequestException('이름을 확인해 주세요.');return value.trim();};
const enabled=(value:unknown)=>{if(value!==true&&value!==false)throw new BadRequestException('사용 여부를 확인해 주세요.');return value?1:0;};
const order=(value:unknown)=>{if(!Number.isSafeInteger(value)||Number(value)<0||Number(value)>1000000)throw new BadRequestException('표시 순서를 확인해 주세요.');return Number(value);};
const duplicate=(error:unknown)=>!!error&&typeof error==='object'&&'code' in error&&error.code==='ER_DUP_ENTRY';

@UseGuards(AdminGuard)
@Controller('admin/portfolio-styles')
export class AdminPortfolioStyleController {
  constructor(private readonly styles:PortfolioStyleRepository){}
  @Get() list(){return this.styles.groups();}
  @Post() async create(@Body() body:Record<string,unknown>){try{await this.styles.createGroup(name(body?.name));return this.styles.groups();}catch(error){if(duplicate(error))throw new ConflictException('이미 등록된 스타일 그룹 이름입니다.');throw error;}}
  @Put(':idx') async update(@Param('idx',ParseIntPipe) idx:number,@Body() body:Record<string,unknown>){try{const result=await this.styles.updateGroup(idx,name(body?.name),enabled(body?.isEnabled),order(body?.displayOrder));if(!Number(result.numAffectedRows))throw new BadRequestException('스타일 그룹을 찾을 수 없습니다.');return this.styles.groups();}catch(error){if(duplicate(error))throw new ConflictException('이미 등록된 스타일 그룹 이름입니다.');throw error;}}
  @Delete(':idx') async remove(@Param('idx',ParseIntPipe) idx:number){if(!await this.styles.deleteGroup(idx))throw new ConflictException('메뉴에 연결되었거나 옵션이 남은 그룹은 삭제할 수 없습니다.');return this.styles.groups();}
  @Post(':idx/options') async addOption(@Param('idx',ParseIntPipe) idx:number,@Body() body:Record<string,unknown>){if(!(await this.styles.groups()).some(group=>Number(group.idx)===idx))throw new BadRequestException('스타일 그룹을 찾을 수 없습니다.');try{await this.styles.createOption(idx,name(body?.label));return this.styles.groups();}catch(error){if(duplicate(error))throw new ConflictException('이미 등록된 옵션입니다.');throw error;}}
  @Put('options/:idx') async updateOption(@Param('idx',ParseIntPipe) idx:number,@Body() body:Record<string,unknown>){try{const result=await this.styles.updateOption(idx,name(body?.label),enabled(body?.isEnabled),order(body?.displayOrder));if(!Number(result.numAffectedRows))throw new BadRequestException('옵션을 찾을 수 없습니다.');return this.styles.groups();}catch(error){if(duplicate(error))throw new ConflictException('그룹에 같은 표시명이 이미 있습니다.');throw error;}}
  @Post('options/:idx/move') async moveOption(@Param('idx',ParseIntPipe) idx:number,@Body() body:Record<string,unknown>){if(body?.direction!==-1&&body?.direction!==1)throw new BadRequestException('이동 방향을 확인해 주세요.');if(!await this.styles.moveOption(idx,body.direction))throw new BadRequestException('옵션을 찾을 수 없습니다.');return this.styles.groups();}
  @Delete('options/:idx') async removeOption(@Param('idx',ParseIntPipe) idx:number){if(!await this.styles.deleteOption(idx))throw new ConflictException('기존 포트폴리오에서 사용하는 옵션은 삭제할 수 없습니다. 사용 안 함으로 변경해 주세요.');return this.styles.groups();}
}
