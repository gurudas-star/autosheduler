import { Module } from '@nestjs/common';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PublishingModule } from '../publishing/publishing.module';
import { QueueModule } from '../queue/queue.module';
import { WorkflowEngineService } from './workflow-engine.service';
import { WorkflowDefinitionsService } from './workflow-definitions.service';
import { ContentService } from './content.service';
import { CreativeService } from './creative.service';
import { WorkflowTasksService } from './workflow-tasks.service';
import { CommentsService } from './comments.service';
import { ContentController } from './content.controller';
import { CreativeController } from './creative.controller';
import { WorkflowsController } from './workflows.controller';
import { WorkflowTasksController } from './workflow-tasks.controller';
import { CommentsController } from './comments.controller';
import { ReviewsController } from './reviews.controller';

@Module({
  imports: [
    WorkspacesModule,
    AuditModule,
    NotificationsModule,
    PublishingModule,
    QueueModule,
  ],
  controllers: [
    ContentController,
    CreativeController,
    WorkflowsController,
    WorkflowTasksController,
    CommentsController,
    ReviewsController,
  ],
  providers: [
    WorkflowEngineService,
    WorkflowDefinitionsService,
    ContentService,
    CreativeService,
    WorkflowTasksService,
    CommentsService,
  ],
  exports: [
    WorkflowEngineService,
    WorkflowDefinitionsService,
    ContentService,
    CreativeService,
    CommentsService,
  ],
})
export class WorkflowModule {}
