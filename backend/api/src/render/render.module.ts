import { Module } from '@nestjs/common';
import { DiagramsModule } from '../diagrams/diagrams.module';
import { RenderController } from './render.controller';
import { RenderService } from './render.service';
import { RendererClient } from './renderer.client';

@Module({
  imports: [DiagramsModule],
  controllers: [RenderController],
  providers: [RenderService, RendererClient],
  exports: [RenderService],
})
export class RenderModule {}
