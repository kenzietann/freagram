import { Module } from '@nestjs/common';
import { FoldersModule } from '../folders/folders.module';
import { DiagramAccessService } from './diagram-access.service';
import { DiagramsController, TrashController } from './diagrams.controller';
import { DiagramsService } from './diagrams.service';
import { LiveDiagramStore } from './live-diagram.store';
import { TrashPurgeService } from './trash-purge.service';
import { VersionsController } from './versions.controller';
import { VersionsService } from './versions.service';

@Module({
  imports: [FoldersModule],
  controllers: [DiagramsController, VersionsController, TrashController],
  providers: [
    DiagramsService,
    DiagramAccessService,
    VersionsService,
    LiveDiagramStore,
    TrashPurgeService,
  ],
  exports: [
    DiagramsService,
    DiagramAccessService,
    VersionsService,
    LiveDiagramStore,
  ],
})
export class DiagramsModule {}
