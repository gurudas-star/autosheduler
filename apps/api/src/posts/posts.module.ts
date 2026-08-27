import { Module } from '@nestjs/common';
import { PostsService } from './posts.service';
import { PostsController } from './posts.controller';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { ApprovalsModule } from '../approvals/approvals.module';

@Module({
  imports: [WorkspacesModule, ApprovalsModule],
  controllers: [PostsController],
  providers: [PostsService],
  exports: [PostsService],
})
export class PostsModule {}
