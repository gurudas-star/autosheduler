import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { AgencyRole, Prisma } from '@prisma/client';
import {
  CreateContentItemInput,
  CreateContentVersionInput,
  UpdateContentItemInput,
} from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { WorkflowEngineService } from './workflow-engine.service';
import { WorkflowDefinitionsService } from './workflow-definitions.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly engine: WorkflowEngineService,
    private readonly definitions: WorkflowDefinitionsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    filters?: {
      workspaceId?: string;
      statusKey?: string;
      platform?: string;
      assignedToMe?: boolean;
      q?: string;
      priority?: string;
    },
  ) {
    const workspaceIds = await this.accessibleWorkspaceIds(
      agencyId,
      userId,
      role,
      filters?.workspaceId,
    );
    const q = filters?.q?.trim();
    return this.prisma.contentItem.findMany({
      where: {
        agencyId,
        workspaceId: { in: workspaceIds },
        ...(filters?.statusKey ? { statusKey: filters.statusKey } : {}),
        ...(filters?.platform
          ? { platform: filters.platform as never }
          : {}),
        ...(filters?.priority
          ? { priority: filters.priority as never }
          : {}),
        ...(filters?.assignedToMe ? { assignedContentUserId: userId } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { topic: { contains: q, mode: 'insensitive' } },
                {
                  currentVersion: {
                    caption: { contains: q, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        currentVersion: true,
        workspace: { select: { id: true, clientName: true } },
        workflowInstance: {
          include: {
            currentNode: { select: { key: true, name: true, type: true } },
          },
        },
        assignedContentUser: {
          select: { id: true, name: true, email: true },
        },
      },
    });
  }

  async get(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const item = await this.prisma.contentItem.findFirst({
      where: { id, agencyId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        currentVersion: true,
        creativeTasks: {
          include: {
            versions: { orderBy: { versionNumber: 'desc' } },
            currentVersion: true,
          },
        },
        workflowInstance: {
          include: {
            currentNode: true,
            tasks: {
              where: { status: { in: ['BACKLOG', 'IN_PROGRESS', 'REVIEW', 'REWORK'] } },
              include: { node: true },
            },
          },
        },
        workspace: { select: { id: true, clientName: true } },
      },
    });
    if (!item) throw new NotFoundException('Content not found');
    await this.workspaces.assertAccess(
      agencyId,
      item.workspaceId,
      userId,
      role,
    );
    return item;
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateContentItemInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );

    const workspace = await this.prisma.workspace.findFirstOrThrow({
      where: { id: input.workspaceId, agencyId },
    });

    if (input.campaignId) {
      const campaign = await this.prisma.campaign.findFirst({
        where: { id: input.campaignId, workspaceId: input.workspaceId },
      });
      if (!campaign) throw new BadRequestException('Campaign not in client');
    }

    const item = await this.prisma.$transaction(async (tx) => {
      const created = await tx.contentItem.create({
        data: {
          agencyId,
          workspaceId: input.workspaceId,
          campaignId: input.campaignId ?? null,
          type: input.type,
          title: input.title,
          topic: input.topic ?? null,
          platform: input.platform ?? null,
          priority: input.priority,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          assignedContentUserId: input.assignedContentUserId ?? userId,
          statusKey: 'DRAFT',
        },
      });

      const version = await tx.contentVersion.create({
        data: {
          contentItemId: created.id,
          versionNumber: 1,
          caption: input.caption ?? '',
          description: input.description ?? '',
          copy: input.copy ?? '',
          cta: input.cta ?? '',
          hashtags: input.hashtags ?? '',
          createdById: userId,
          changeNote: 'Initial version',
        },
      });

      return tx.contentItem.update({
        where: { id: created.id },
        data: { currentVersionId: version.id },
        include: { currentVersion: true },
      });
    });

    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'content.created',
      entity: 'content_item',
      entityId: item.id,
      after: { title: item.title, workspaceId: item.workspaceId },
    });

    const assigneeId = item.assignedContentUserId;
    if (assigneeId && assigneeId !== userId) {
      await this.notifications.emit({
        agencyId,
        templateKey: 'content.assigned',
        userId: assigneeId,
        vars: {
          title: item.title,
          statusKey: item.statusKey,
        },
        entityType: 'content_item',
        entityId: item.id,
        fallbackMessage: `You were assigned content "${item.title}"`,
      });
    }

    if (input.startWorkflow !== false) {
      let definitionId = input.workflowDefinitionId ?? workspace.workflowDefinitionId;
      if (!definitionId) {
        const templates = await this.definitions.ensureDemoTemplates(agencyId);
        definitionId = templates.templateA.id;
        await this.prisma.workspace.update({
          where: { id: workspace.id },
          data: { workflowDefinitionId: definitionId },
        });
      }
      await this.engine.start({
        contentItemId: item.id,
        definitionId,
        actorUserId: userId,
        actorRole: role,
      });
    }

    return this.get(agencyId, userId, role, item.id);
  }

  async update(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
    input: UpdateContentItemInput,
  ) {
    const existing = await this.get(agencyId, userId, role, id);
    const data: Prisma.ContentItemUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.topic !== undefined) data.topic = input.topic;
    if (input.platform !== undefined) data.platform = input.platform;
    if (input.priority !== undefined) data.priority = input.priority;
    if (input.dueAt !== undefined) {
      data.dueAt = input.dueAt ? new Date(input.dueAt) : null;
    }
    if (input.assignedContentUserId !== undefined) {
      data.assignedContentUser = input.assignedContentUserId
        ? { connect: { id: input.assignedContentUserId } }
        : { disconnect: true };
    }
    if (input.campaignId !== undefined) {
      data.campaign = input.campaignId
        ? { connect: { id: input.campaignId } }
        : { disconnect: true };
    }

    const updated = await this.prisma.contentItem.update({
      where: { id },
      data,
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'content.updated',
      entity: 'content_item',
      entityId: id,
      before: { title: existing.title, statusKey: existing.statusKey },
      after: { title: updated.title, statusKey: updated.statusKey },
    });

    if (
      input.assignedContentUserId &&
      input.assignedContentUserId !== existing.assignedContentUserId &&
      input.assignedContentUserId !== userId
    ) {
      await this.notifications.emit({
        agencyId,
        templateKey: 'content.assigned',
        userId: input.assignedContentUserId,
        vars: {
          title: updated.title,
          statusKey: updated.statusKey,
        },
        entityType: 'content_item',
        entityId: id,
        fallbackMessage: `You were assigned content "${updated.title}"`,
      });
    }

    return this.get(agencyId, userId, role, id);
  }

  async addVersion(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
    input: CreateContentVersionInput,
  ) {
    await this.get(agencyId, userId, role, id);
    const last = await this.prisma.contentVersion.findFirst({
      where: { contentItemId: id },
      orderBy: { versionNumber: 'desc' },
    });
    const versionNumber = (last?.versionNumber ?? 0) + 1;
    const version = await this.prisma.$transaction(async (tx) => {
      const created = await tx.contentVersion.create({
        data: {
          contentItemId: id,
          versionNumber,
          caption: input.caption ?? '',
          description: input.description ?? '',
          copy: input.copy ?? '',
          cta: input.cta ?? '',
          hashtags: input.hashtags ?? '',
          changeNote: input.changeNote,
          createdById: userId,
        },
      });
      await tx.contentItem.update({
        where: { id },
        data: { currentVersionId: created.id },
      });
      return created;
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'content.version_created',
      entity: 'content_version',
      entityId: version.id,
      after: { contentItemId: id, versionNumber },
    });
    return version;
  }

  async submit(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
    comment?: string,
  ) {
    const item = await this.get(agencyId, userId, role, id);
    if (!item.workflowInstance) {
      throw new BadRequestException('Workflow not started');
    }
    return this.engine.transition({
      instanceId: item.workflowInstance.id,
      action: 'SUBMIT',
      actor: { userId, role },
      comment,
      visibility: 'internal',
    });
  }

  async timeline(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const item = await this.get(agencyId, userId, role, id);
    if (!item.workflowInstance) {
      return { instanceId: null, status: 'NOT_STARTED', steps: [], events: [] };
    }
    return this.engine.getTimeline(item.workflowInstance.id);
  }

  private async accessibleWorkspaceIds(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    only?: string,
  ) {
    if (only) {
      await this.workspaces.assertAccess(agencyId, only, userId, role);
      return [only];
    }
    const rows = await this.workspaces.list(agencyId, userId, role);
    return rows.map((r) => r.id);
  }
}
