import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { InboxController } from './inbox.controller';
import { InboxService } from './inbox.service';

@Module({
  imports: [WorkspacesModule],
  controllers: [InboxController],
  providers: [InboxService],
})
export class InboxModule {}
