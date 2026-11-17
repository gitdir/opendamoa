import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { ManagementModule } from '../management/management.module';
import { BoardController, BoardFileController, BoardInlineImageController, AdminBoardController } from './board.controller';
import { BoardRepository } from './board.repository';
import { BoardService } from './board.service';

@Module({ imports:[AdminModule,ManagementModule], controllers:[BoardFileController,BoardInlineImageController,AdminBoardController,BoardController], providers:[BoardRepository,BoardService], exports:[BoardRepository] })
export class BoardModule {}
