import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgencyRole, CommentVisibility } from '@prisma/client';
import { CreateCommentInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    opts: {
      entityType: string;
      entityId: string;
      /** If true (client portal later), only client-visible */
      clientOnly?: boolean;
    },
  ) {
    const workspaceId = await this.resolveWorkspaceId(
      agencyId,
      opts.entityType,
      opts.entityId,
    );
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);

    return this.prisma.comment.findMany({
      where: {
        agencyId,
        entityType: opts.entityType,
        entityId: opts.entityId,
        deletedAt: null,
        ...(opts.clientOnly ? { visibility: 'client' } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, name: true, email: true, role: true } },
        mentions: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        replies: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' },
          include: {
            author: {
              select: { id: true, name: true, email: true, role: true },
            },
            mentions: {
              include: {
                user: { select: { id: true, name: true, email: true } },
              },
            },
          },
        },
      },
    });
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateCommentInput,
  ) {
    const workspaceId = await this.resolveWorkspaceId(
      agencyId,
      input.entityType,
      input.entityId,
    );
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);

    if (input.parentId) {
      const parent = await this.prisma.comment.findFirst({
        where: {
          id: input.parentId,
          agencyId,
          entityType: input.entityType,
          entityId: input.entityId,
          deletedAt: null,
        },
      });
      if (!parent) throw new BadRequestException('Parent comment not found');
    }

    // Clients (future) cannot post internal; staff can post either
    let visibility: CommentVisibility = input.visibility ?? 'internal';
    if (role === ('client' as AgencyRole)) {
      visibility = 'client';
    }

    const mentionIds = await this.resolveMentions(
      agencyId,
      input.body,
      input.mentionUserIds ?? [],
    );

    const comment = await this.prisma.comment.create({
      data: {
        agencyId,
        entityType: input.entityType,
        entityId: input.entityId,
        parentId: input.parentId ?? null,
        authorUserId: userId,
        body: input.body,
        visibility,
        mentions: {
          create: mentionIds.map((uid) => ({ userId: uid })),
        },
      },
      include: {
        author: { select: { id: true, name: true, email: true } },
        mentions: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'comment.created',
      entity: 'comment',
      entityId: comment.id,
      after: {
        entityType: input.entityType,
        entityId: input.entityId,
        visibility,
        mentionCount: mentionIds.length,
      },
    });

    const actorName = comment.author?.name ?? 'Someone';
    const snippet =
      input.body.length > 120 ? `${input.body.slice(0, 117)}...` : input.body;
    const mentionTargets = mentionIds.filter((uid) => uid !== userId);
    if (mentionTargets.length) {
      await this.notifications.emit({
        agencyId,
        templateKey: 'comment.mention',
        userIds: mentionTargets,
        vars: { actorName, snippet },
        entityType: input.entityType,
        entityId: input.entityId,
        fallbackMessage: `${actorName} mentioned you: ${snippet}`,
      });
    }

    return comment;
  }

  /** Soft-delete only — body stays immutable for history */
  async softDelete(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    commentId: string,
  ) {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, agencyId, deletedAt: null },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (
      comment.authorUserId !== userId &&
      role !== 'owner' &&
      role !== 'admin'
    ) {
      throw new ForbiddenException('Cannot delete this comment');
    }
    await this.prisma.comment.update({
      where: { id: commentId },
      data: { deletedAt: new Date() },
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'comment.soft_deleted',
      entity: 'comment',
      entityId: commentId,
    });
    return { ok: true };
  }

  private async resolveMentions(
    agencyId: string,
    body: string,
    explicit: string[],
  ) {
    const emails = [...body.matchAll(/@([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g)].map(
      (m) => m[1].toLowerCase(),
    );
    const byEmail = emails.length
      ? await this.prisma.user.findMany({
          where: { agencyId, email: { in: emails } },
          select: { id: true },
        })
      : [];
    const ids = new Set<string>([...explicit, ...byEmail.map((u) => u.id)]);
    if (!ids.size) return [];
    const valid = await this.prisma.user.findMany({
      where: { agencyId, id: { in: [...ids] } },
      select: { id: true },
    });
    return valid.map((u) => u.id);
  }

  private async resolveWorkspaceId(
    agencyId: string,
    entityType: string,
    entityId: string,
  ): Promise<string> {
    switch (entityType) {
      case 'content_item': {
        const row = await this.prisma.contentItem.findFirst({
          where: { id: entityId, agencyId },
          select: { workspaceId: true },
        });
        if (!row) throw new NotFoundException('Content not found');
        return row.workspaceId;
      }
      case 'content_version': {
        const row = await this.prisma.contentVersion.findFirst({
          where: { id: entityId, contentItem: { agencyId } },
          select: { contentItem: { select: { workspaceId: true } } },
        });
        if (!row) throw new NotFoundException('Content version not found');
        return row.contentItem.workspaceId;
      }
      case 'creative_task': {
        const row = await this.prisma.creativeTask.findFirst({
          where: { id: entityId, contentItem: { agencyId } },
          select: { contentItem: { select: { workspaceId: true } } },
        });
        if (!row) throw new NotFoundException('Creative task not found');
        return row.contentItem.workspaceId;
      }
      case 'creative_version': {
        const row = await this.prisma.creativeVersion.findFirst({
          where: {
            id: entityId,
            creativeTask: { contentItem: { agencyId } },
          },
          select: {
            creativeTask: {
              select: { contentItem: { select: { workspaceId: true } } },
            },
          },
        });
        if (!row) throw new NotFoundException('Creative version not found');
        return row.creativeTask.contentItem.workspaceId;
      }
      case 'workflow_task': {
        const row = await this.prisma.workflowTask.findFirst({
          where: { id: entityId, agencyId },
          select: { instance: { select: { workspaceId: true } } },
        });
        if (!row) throw new NotFoundException('Task not found');
        return row.instance.workspaceId;
      }
      case 'workflow_instance': {
        const row = await this.prisma.workflowInstance.findFirst({
          where: { id: entityId, agencyId },
          select: { workspaceId: true },
        });
        if (!row) throw new NotFoundException('Instance not found');
        return row.workspaceId;
      }
      default:
        throw new BadRequestException('Unsupported entityType');
    }
  }
}
