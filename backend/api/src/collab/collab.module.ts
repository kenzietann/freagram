import { Module } from '@nestjs/common';
import { DiagramsModule } from '../diagrams/diagrams.module';
import { UsersModule } from '../users/users.module';
import { CollabGateway } from './collab.gateway';
import { CollabService } from './collab.service';

/** Live collaboration: Yjs documents over WebSockets. */
@Module({
  imports: [DiagramsModule, UsersModule],
  providers: [CollabService, CollabGateway],
  exports: [CollabService],
})
export class CollabModule {}
