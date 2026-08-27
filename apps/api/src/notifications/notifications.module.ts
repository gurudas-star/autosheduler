import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { EmailStubService } from './email-stub.service';
import { QueueModule } from '../queue/queue.module';

@Module({
  imports: [QueueModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, EmailStubService],
  exports: [NotificationsService, EmailStubService],
})
export class NotificationsModule {}
