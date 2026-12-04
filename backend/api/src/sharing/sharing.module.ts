import { Module } from '@nestjs/common';
import { DiagramsModule } from '../diagrams/diagrams.module';
import { RenderModule } from '../render/render.module';
import { SharingHousekeepingService } from './sharing-housekeeping.service';
import { SharedController, SharingController } from './sharing.controller';
import { SharingService } from './sharing.service';

@Module({
  imports: [DiagramsModule, RenderModule],
  controllers: [SharingController, SharedController],
  providers: [SharingService, SharingHousekeepingService],
  exports: [SharingService],
})
export class SharingModule {}
