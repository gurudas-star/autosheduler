import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { AgenciesModule } from './agencies/agencies.module';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { SocialAccountsModule } from './social-accounts/social-accounts.module';
import { MediaModule } from './media/media.module';
import { PostsModule } from './posts/posts.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { AiModule } from './ai/ai.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { BillingModule } from './billing/billing.module';
import { ClientPortalModule } from './client-portal/client-portal.module';
import { NotificationsModule } from './notifications/notifications.module';
import { CrmModule } from './crm/crm.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { LibraryModule } from './library/library.module';
import { TasksModule } from './tasks/tasks.module';
import { VaultModule } from './vault/vault.module';
import { InvoicesModule } from './invoices/invoices.module';
import { InboxModule } from './inbox/inbox.module';
import { AutomationsModule } from './automations/automations.module';
import { ReportsModule } from './reports/reports.module';
import { HealthController } from './health.controller';
import { QueueModule } from './queue/queue.module';
import { AuditModule } from './audit/audit.module';
import { DepartmentsModule } from './departments/departments.module';
import { ClientsModule } from './clients/clients.module';
import { FilesModule } from './files/files.module';
import { WorkflowModule } from './workflow/workflow.module';
import { PublishingModule } from './publishing/publishing.module';
import { DashboardsModule } from './dashboards/dashboards.module';
import { SearchModule } from './search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    FilesModule,
    AuditModule,
    QueueModule,
    AuthModule,
    AgenciesModule,
    DepartmentsModule,
    WorkspacesModule,
    ClientsModule,
    WorkflowModule,
    PublishingModule,
    DashboardsModule,
    SearchModule,
    SocialAccountsModule,
    MediaModule,
    PostsModule,
    ApprovalsModule,
    ClientPortalModule,
    NotificationsModule,
    CrmModule,
    CampaignsModule,
    LibraryModule,
    TasksModule,
    VaultModule,
    InvoicesModule,
    InboxModule,
    AutomationsModule,
    ReportsModule,
    AiModule,
    AnalyticsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
