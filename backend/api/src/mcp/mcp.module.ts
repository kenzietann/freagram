import { Module } from '@nestjs/common';
import { CommentsModule } from '../comments/comments.module';
import { DiagramsModule } from '../diagrams/diagrams.module';
import { FoldersModule } from '../folders/folders.module';
import { RenderModule } from '../render/render.module';
import { SharingModule } from '../sharing/sharing.module';
import { McpServerFactory } from './mcp-server.factory';
import { McpController } from './mcp.controller';

@Module({
  imports: [
    DiagramsModule,
    FoldersModule,
    SharingModule,
    RenderModule,
    CommentsModule,
  ],
  controllers: [McpController],
  providers: [McpServerFactory],
})
export class McpModule {}
