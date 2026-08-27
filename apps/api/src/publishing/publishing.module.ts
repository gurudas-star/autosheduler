import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AuditModule } from '../audit/audit.module';
import { QueueModule } from '../queue/queue.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PublishingQueueService } from './publishing-queue.service';
import { PublishingController } from './publishing.controller';

@Module({
  imports: [
    WorkspacesModule,
    AuditModule,
    QueueModule,
    NotificationsModule,
  ],
  controllers: [PublishingController],
  providers: [PublishingQueueService],
  exports: [PublishingQueueService],
})
export class PublishingModule {}
