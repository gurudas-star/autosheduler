import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Notification, Prisma } from '@prisma/client';
import { UpsertNotificationTemplateInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { EmailStubService } from './email-stub.service';

export type NotificationEmitInput = {
  agencyId: string;
  templateKey: string;
  /** Single recipient; omit/null = agency-wide in-app broadcast */
  userId?: string | null;
  /** Extra recipients (each gets own row + email) */
  userIds?: string[];
  vars?: Record<string, string>;
  entityType?: string;
  entityId?: string;
  postId?: string;
  /** Override message if template missing */
  fallbackMessage?: string;
};

const DEFAULT_TEMPLATES: Array<{
  key: string;
  name: string;
  subjectTemplate: string;
  bodyTemplate: string;
  channelEmail: boolean;
}> = [
  {
    key: 'workflow.transition',
    name: 'Workflow moved',
    subjectTemplate: '[AgencyFlow] {{title}} — {{action}}',
    bodyTemplate: '{{title}}: {{fromNode}} → {{toNode}} ({{action}})',
    channelEmail: false,
  },
  {
    key: 'workflow.rework',
    name: 'Rework requested',
    subjectTemplate: '[AgencyFlow] Rework needed: {{title}}',
    bodyTemplate:
      'Rework required for "{{title}}". Reason: {{reason}}. Destination: {{toNode}}.',
    channelEmail: true,
  },
  {
    key: 'workflow.client_decision',
    name: 'Client decision',
    subjectTemplate: '[AgencyFlow] Client {{decision}}: {{title}}',
    bodyTemplate: 'Client {{decision}} on "{{title}}". {{reason}}',
    channelEmail: true,
  },
  {
    key: 'comment.mention',
    name: 'Mentioned in a comment',
    subjectTemplate: '[AgencyFlow] You were mentioned',
    bodyTemplate: '{{actorName}} mentioned you: {{snippet}}',
    channelEmail: true,
  },
  {
    key: 'content.assigned',
    name: 'Content assigned',
    subjectTemplate: '[AgencyFlow] Assigned: {{title}}',
    bodyTemplate: 'You were assigned content "{{title}}" ({{statusKey}}).',
    channelEmail: true,
  },
  {
    key: 'workflow.sla_breach',
    name: 'SLA breach',
    subjectTemplate: '[AgencyFlow] SLA {{levelLabel}}: {{title}}',
    bodyTemplate:
      'Task for "{{title}}" ({{clientName}}) at {{nodeName}} is {{levelLabel}}. Due {{dueAt}}.',
    channelEmail: true,
  },
];

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly email: EmailStubService,
  ) {}

  list(agencyId: string, userId: string, limit = 50) {
    return this.prisma.notification.findMany({
      where: {
        agencyId,
        OR: [{ userId: null }, { userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
      include: {
        post: {
          select: {
            id: true,
            status: true,
            workspaceId: true,
            workspace: { select: { clientName: true } },
          },
        },
      },
    });
  }

  async markRead(agencyId: string, userId: string, id: string) {
    const row = await this.prisma.notification.findFirst({
      where: {
        id,
        agencyId,
        OR: [{ userId: null }, { userId }],
      },
    });
    if (!row) throw new NotFoundException('Notification not found');
    return this.prisma.notification.update({
      where: { id },
      data: { read: true },
    });
  }

  markAllRead(agencyId: string, userId: string) {
    return this.prisma.notification.updateMany({
      where: {
        agencyId,
        read: false,
        OR: [{ userId: null }, { userId }],
      },
      data: { read: true },
    });
  }

  async listTemplates(agencyId: string) {
    await this.ensureDefaultTemplates(agencyId);
    return this.prisma.notificationTemplate.findMany({
      where: { agencyId },
      orderBy: { key: 'asc' },
    });
  }

  async upsertTemplate(
    agencyId: string,
    input: UpsertNotificationTemplateInput,
  ) {
    return this.prisma.notificationTemplate.upsert({
      where: {
        agencyId_key: { agencyId, key: input.key },
      },
      create: {
        agencyId,
        key: input.key,
        name: input.name,
        channelInApp: input.channelInApp,
        channelEmail: input.channelEmail,
        subjectTemplate: input.subjectTemplate ?? '',
        bodyTemplate: input.bodyTemplate,
        isActive: input.isActive,
      },
      update: {
        name: input.name,
        channelInApp: input.channelInApp,
        channelEmail: input.channelEmail,
        subjectTemplate: input.subjectTemplate ?? '',
        bodyTemplate: input.bodyTemplate,
        isActive: input.isActive,
      },
    });
  }

  async ensureDefaultTemplates(agencyId: string) {
    for (const t of DEFAULT_TEMPLATES) {
      await this.prisma.notificationTemplate.upsert({
        where: { agencyId_key: { agencyId, key: t.key } },
        create: {
          agencyId,
          key: t.key,
          name: t.name,
          subjectTemplate: t.subjectTemplate,
          bodyTemplate: t.bodyTemplate,
          channelInApp: true,
          channelEmail: t.channelEmail,
        },
        update: {},
      });
    }
    return this.prisma.notificationTemplate.findMany({
      where: { agencyId },
      orderBy: { key: 'asc' },
    });
  }

  /**
   * Central notification bus entrypoint.
   * Creates in-app rows and enqueues stub email jobs when template enables email.
   */
  async emit(input: NotificationEmitInput) {
    await this.ensureDefaultTemplates(input.agencyId);
    const template = await this.prisma.notificationTemplate.findUnique({
      where: {
        agencyId_key: {
          agencyId: input.agencyId,
          key: input.templateKey,
        },
      },
    });

    const vars = input.vars ?? {};
    const body = template
      ? this.interpolate(template.bodyTemplate, vars)
      : input.fallbackMessage ??
        `${input.templateKey}: ${JSON.stringify(vars)}`;
    const subject = template
      ? this.interpolate(template.subjectTemplate || body, vars)
      : body;

    const channelInApp = template?.channelInApp ?? true;
    const channelEmail = template?.channelEmail ?? false;

    const recipientIds = new Set<string>();
    if (input.userId) recipientIds.add(input.userId);
    for (const id of input.userIds ?? []) recipientIds.add(id);

    const targets =
      recipientIds.size > 0 ? [...recipientIds] : ([null] as (string | null)[]);

    const created: Notification[] = [];
    for (const userId of targets) {
      if (!channelInApp && !channelEmail) continue;

      const row = await this.prisma.notification.create({
        data: {
          agencyId: input.agencyId,
          userId,
          postId: input.postId,
          type: input.templateKey,
          message: body,
          templateKey: input.templateKey,
          entityType: input.entityType,
          entityId: input.entityId,
          emailStatus: channelEmail && userId ? 'pending' : 'skipped',
          payloadJson: {
            vars,
            subject,
          } as Prisma.InputJsonValue,
        },
      });
      created.push(row);

      if (channelEmail && userId) {
        const user = await this.prisma.user.findFirst({
          where: { id: userId, agencyId: input.agencyId },
          select: { email: true, name: true },
        });
        if (user?.email) {
          try {
            await this.queue.enqueueNotifyEmail({
              notificationId: row.id,
              agencyId: input.agencyId,
              to: user.email,
              subject,
              body,
              templateKey: input.templateKey,
            });
          } catch (err) {
            this.logger.warn(
              `Failed to enqueue email for ${row.id}: ${(err as Error).message}`,
            );
            // Dev fallback: log stub immediately if Redis unavailable
            this.email.sendStub({
              to: user.email,
              subject,
              body,
              templateKey: input.templateKey,
              notificationId: row.id,
            });
            await this.prisma.notification.update({
              where: { id: row.id },
              data: { emailStatus: 'stubbed_inline' },
            });
          }
        } else {
          await this.prisma.notification.update({
            where: { id: row.id },
            data: { emailStatus: 'skipped' },
          });
        }
      }
    }

    return created;
  }

  interpolate(template: string, vars: Record<string, string>) {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      return vars[key] ?? '';
    });
  }
}
