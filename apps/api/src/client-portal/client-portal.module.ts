import { Module } from '@nestjs/common';
import { ClientPortalService } from './client-portal.service';
import { ClientPortalController } from './client-portal.controller';
import { ClientJwtStrategy } from './client-jwt.strategy';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { ApprovalsModule } from '../approvals/approvals.module';
import { AuthModule } from '../auth/auth.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    WorkspacesModule,
    ApprovalsModule,
    AuthModule,
    WorkflowModule,
    AuditModule,
  ],
  controllers: [ClientPortalController],
  providers: [ClientPortalService, ClientJwtStrategy],
  exports: [ClientPortalService],
})
export class ClientPortalModule {}
