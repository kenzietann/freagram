import { Module } from '@nestjs/common';
import { FoldersModule } from '../folders/folders.module';
import { DiagramAccessService } from './diagram-access.service';
import { DiagramsController, TrashController } from './diagrams.controller';
import { DiagramsService } from './diagrams.service';
import { TrashPurgeService } from './trash-purge.service';

@Module({
  imports: [FoldersModule],
  controllers: [DiagramsController, TrashController],
  providers: [DiagramsService, DiagramAccessService, TrashPurgeService],
  exports: [DiagramsService, DiagramAccessService],
})
export class DiagramsModule {}
