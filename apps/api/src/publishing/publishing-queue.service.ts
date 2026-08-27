import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AgencyRole,
  Platform,
  PostStatus,
  PublishingQueueStatus,
} from '@prisma/client';
import {
  EnqueuePublishingInput,
  SchedulePublishingInput,
} from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { QueueService } from '../queue/queue.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PublishingQueueService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly queues: QueueService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  list(
    agencyId: string,
    _userId: string,
    _role: AgencyRole,
    filters?: {
      workspaceId?: string;
      status?: string;
    },
  ) {
    return this.prisma.publishingQueueItem.findMany({
      where: {
        agencyId,
        ...(filters?.workspaceId ? { workspaceId: filters.workspaceId } : {}),
        ...(filters?.status
          ? { status: filters.status as PublishingQueueStatus }
          : {}),
      },
      orderBy: [{ status: 'asc' }, { scheduledAt: 'asc' }, { createdAt: 'desc' }],
      include: {
        workspace: { select: { id: true, clientName: true } },
        contentItem: {
          select: {
            id: true,
            title: true,
            statusKey: true,
            platform: true,
            type: true,
          },
        },
        socialAccount: {
          select: {
            id: true,
            platform: true,
            displayName: true,
            status: true,
          },
        },
        post: {
          select: {
            id: true,
            status: true,
            scheduledAt: true,
            contentFormat: true,
          },
        },
      },
      take: 200,
    });
  }

  /**
   * Called when workflow lands on PUBLISH / READY_TO_PUBLISH.
   * Creates Post + queue rows from current content/creative versions.
   */
  async enqueueFromWorkflow(input: {
    agencyId: string;
    contentItemId: string;
    actorUserId?: string | null;
    scheduledAt?: Date | null;
  }) {
    return this.enqueueInternal({
      agencyId: input.agencyId,
      contentItemId: input.contentItemId,
      actorUserId: input.actorUserId ?? null,
      scheduledAt: input.scheduledAt ?? null,
      socialAccountIds: undefined,
      contentFormat: undefined,
      requireAccounts: false,
    });
  }

  async enqueueManual(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: EnqueuePublishingInput,
  ) {
    const content = await this.prisma.contentItem.findFirst({
      where: { id: input.contentItemId, agencyId },
    });
    if (!content) throw new NotFoundException('Content item not found');
    await this.workspaces.assertAccess(
      agencyId,
      content.workspaceId,
      userId,
      role,
    );
    return this.enqueueInternal({
      agencyId,
      contentItemId: input.contentItemId,
      actorUserId: userId,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
      socialAccountIds: input.socialAccountIds,
      contentFormat: input.contentFormat,
      requireAccounts: true,
    });
  }

  private async enqueueInternal(opts: {
    agencyId: string;
    contentItemId: string;
    actorUserId: string | null;
    scheduledAt: Date | null;
    socialAccountIds?: string[];
    contentFormat?: string;
    requireAccounts: boolean;
  }) {
    const content = await this.prisma.contentItem.findFirst({
      where: { id: opts.contentItemId, agencyId: opts.agencyId },
      include: {
        currentVersion: true,
        creativeTasks: {
          include: { currentVersion: true },
          take: 1,
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!content) throw new NotFoundException('Content item not found');

    const existingOpen = await this.prisma.publishingQueueItem.findFirst({
      where: {
        contentItemId: content.id,
        status: { in: ['pending', 'scheduled', 'publishing'] },
      },
    });
    if (existingOpen) {
      return this.prisma.publishingQueueItem.findMany({
        where: {
          contentItemId: content.id,
          status: { in: ['pending', 'scheduled', 'publishing'] },
        },
        include: {
          socialAccount: true,
          post: true,
          contentItem: { select: { id: true, title: true, statusKey: true } },
        },
      });
    }

    let accounts = await this.prisma.socialAccount.findMany({
      where: {
        workspaceId: content.workspaceId,
        status: { in: ['connected', 'expiring'] },
        ...(opts.socialAccountIds?.length
          ? { id: { in: opts.socialAccountIds } }
          : content.platform
            ? { platform: content.platform }
            : {}),
      },
    });

    if (!accounts.length && !content.platform && !opts.socialAccountIds?.length) {
      accounts = await this.prisma.socialAccount.findMany({
        where: {
          workspaceId: content.workspaceId,
          status: { in: ['connected', 'expiring'] },
        },
      });
    }

    if (!accounts.length) {
      if (opts.requireAccounts) {
        throw new BadRequestException(
          'No connected social accounts for this workspace',
        );
      }
      await this.notifications.emit({
        agencyId: opts.agencyId,
        templateKey: 'workflow.transition',
        userId: null,
        vars: {
          title: content.title,
          fromNode: content.statusKey,
          toNode: 'READY_TO_PUBLISH',
          action: 'PUBLISH_QUEUED',
        },
        entityType: 'content_item',
        entityId: content.id,
        fallbackMessage: `"${content.title}" ready to publish — connect a social account`,
      });
      return [];
    }

    if (
      opts.socialAccountIds?.length &&
      accounts.length !== opts.socialAccountIds.length
    ) {
      throw new BadRequestException(
        'One or more social accounts were not found or not connected',
      );
    }

    const version = content.currentVersion;
    const creative = content.creativeTasks[0]?.currentVersion;
    const caption = version?.caption || version?.copy || content.title;
    const hashtags = version?.hashtags ?? '';
    const mediaAssetId = creative?.mediaAssetId ?? null;
    const format =
      opts.contentFormat ??
      (content.platform === 'youtube' ? 'short' : 'feed');

    const wantsSchedule = Boolean(opts.scheduledAt);
    const postStatus: PostStatus = wantsSchedule ? 'scheduled' : 'draft';

    const post = await this.prisma.post.create({
      data: {
        workspaceId: content.workspaceId,
        campaignId: content.campaignId,
        mediaAssetId,
        contentFormat: format,
        status: postStatus,
        scheduledAt: opts.scheduledAt,
        createdById: opts.actorUserId,
        targets: {
          create: accounts.map((a) => ({
            socialAccountId: a.id,
            platform: a.platform,
            caption,
            hashtags,
          })),
        },
      },
      include: { targets: true },
    });

    await this.prisma.contentItem.update({
      where: { id: content.id },
      data: { postId: post.id },
    });

    const items: Array<{
      id: string;
      platform: Platform;
      status: PublishingQueueStatus;
      postId: string | null;
    }> = [];
    for (const account of accounts) {
      const row = await this.prisma.publishingQueueItem.create({
        data: {
          agencyId: opts.agencyId,
          workspaceId: content.workspaceId,
          contentItemId: content.id,
          contentVersionId: version?.id,
          creativeVersionId: creative?.id,
          platform: account.platform,
          socialAccountId: account.id,
          scheduledAt: opts.scheduledAt,
          status: wantsSchedule ? 'scheduled' : 'pending',
          postId: post.id,
        },
        include: {
          socialAccount: {
            select: { id: true, platform: true, displayName: true },
          },
          contentItem: { select: { id: true, title: true, statusKey: true } },
          post: { select: { id: true, status: true, scheduledAt: true } },
        },
      });
      items.push(row);
    }

    if (wantsSchedule && opts.scheduledAt) {
      try {
        await this.queues.removePublishJob(post.id);
        await this.queues.enqueuePublish(
          {
            postId: post.id,
            agencyId: opts.agencyId,
            workspaceId: content.workspaceId,
          },
          opts.scheduledAt,
        );
      } catch {
        // Redis/BullMQ unavailable — leave scheduled; publisher can retry
      }
    }

    await this.audit.write({
      agencyId: opts.agencyId,
      actorUserId: opts.actorUserId,
      action: 'publishing.enqueued',
      entity: 'content_item',
      entityId: content.id,
      after: {
        postId: post.id,
        platforms: accounts.map((a) => a.platform),
        scheduledAt: opts.scheduledAt,
      },
    });

    await this.notifications.emit({
      agencyId: opts.agencyId,
      templateKey: 'workflow.transition',
      userId: null,
      vars: {
        title: content.title,
        fromNode: content.statusKey,
        toNode: 'PUBLISH_QUEUE',
        action: 'ENQUEUE',
      },
      entityType: 'content_item',
      entityId: content.id,
      postId: post.id,
      fallbackMessage: `"${content.title}" added to publishing queue`,
    });

    return items;
  }

  async schedule(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
    input: SchedulePublishingInput,
  ) {
    const item = await this.prisma.publishingQueueItem.findFirst({
      where: { id, agencyId },
      include: { post: true, contentItem: true },
    });
    if (!item) throw new NotFoundException('Queue item not found');
    await this.workspaces.assertAccess(
      agencyId,
      item.workspaceId,
      userId,
      role,
    );
    if (!item.postId || !item.post) {
      throw new BadRequestException('Queue item has no linked post');
    }
    if (!['pending', 'scheduled', 'failed'].includes(item.status)) {
      throw new BadRequestException(`Cannot reschedule item in ${item.status}`);
    }

    const scheduledAt = new Date(input.scheduledAt);
    const siblings = await this.prisma.publishingQueueItem.findMany({
      where: { postId: item.postId, agencyId },
    });

    await this.prisma.$transaction([
      this.prisma.post.update({
        where: { id: item.postId },
        data: { status: 'scheduled', scheduledAt },
      }),
      this.prisma.publishingQueueItem.updateMany({
        where: { postId: item.postId, agencyId },
        data: { status: 'scheduled', scheduledAt, error: null },
      }),
    ]);

    try {
      await this.queues.removePublishJob(item.postId);
      await this.queues.enqueuePublish(
        {
          postId: item.postId,
          agencyId,
          workspaceId: item.workspaceId,
        },
        scheduledAt,
      );
    } catch {
      // Redis/BullMQ unavailable (e.g. Redis <5) — DB schedule still persists
    }

    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'publishing.scheduled',
      entity: 'publishing_queue_item',
      entityId: id,
      after: { scheduledAt, siblingCount: siblings.length },
    });

    return this.prisma.publishingQueueItem.findMany({
      where: { postId: item.postId, agencyId },
      include: {
        socialAccount: true,
        post: true,
        contentItem: { select: { id: true, title: true, statusKey: true } },
      },
    });
  }

  async retry(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const item = await this.prisma.publishingQueueItem.findFirst({
      where: { id, agencyId },
    });
    if (!item) throw new NotFoundException('Queue item not found');
    await this.workspaces.assertAccess(
      agencyId,
      item.workspaceId,
      userId,
      role,
    );
    if (!item.postId) {
      throw new BadRequestException('Queue item has no linked post');
    }
    if (!['failed', 'scheduled', 'pending'].includes(item.status)) {
      throw new BadRequestException(`Cannot retry item in ${item.status}`);
    }

    const scheduledAt = item.scheduledAt ?? new Date();
    await this.prisma.post.update({
      where: { id: item.postId },
      data: { status: 'scheduled', scheduledAt },
    });
    await this.prisma.publishingQueueItem.updateMany({
      where: { postId: item.postId, agencyId },
      data: { status: 'scheduled', scheduledAt, error: null },
    });
    await this.prisma.postPlatformTarget.updateMany({
      where: { postId: item.postId, publishStatus: 'failed' },
      data: { publishStatus: 'pending', error: null },
    });

    try {
      await this.queues.removePublishJob(item.postId);
      await this.queues.enqueuePublish(
        {
          postId: item.postId,
          agencyId,
          workspaceId: item.workspaceId,
        },
        scheduledAt,
      );
    } catch {
      /* Redis optional for smoke */
    }

    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'publishing.retry',
      entity: 'publishing_queue_item',
      entityId: id,
    });

    return this.prisma.publishingQueueItem.findMany({
      where: { postId: item.postId, agencyId },
      include: {
        socialAccount: true,
        post: true,
        contentItem: { select: { id: true, title: true, statusKey: true } },
      },
    });
  }

  /** Sync queue item statuses from Post after worker runs */
  async syncFromPost(postId: string, agencyId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, workspace: { agencyId } },
      include: { targets: true },
    });
    if (!post) return;

    if (post.status === 'published') {
      for (const t of post.targets) {
        await this.prisma.publishingQueueItem.updateMany({
          where: {
            postId,
            agencyId,
            platform: t.platform as Platform,
          },
          data: {
            status: 'published',
            publishedUrl: t.permalink,
            error: null,
          },
        });
      }
    } else if (post.status === 'failed') {
      await this.prisma.publishingQueueItem.updateMany({
        where: { postId, agencyId, status: { in: ['scheduled', 'publishing'] } },
        data: {
          status: 'failed',
          error: post.targets.find((t) => t.error)?.error ?? 'Publish failed',
        },
      });
    } else if (post.status === 'publishing') {
      await this.prisma.publishingQueueItem.updateMany({
        where: { postId, agencyId, status: 'scheduled' },
        data: { status: 'publishing' },
      });
    }
  }
}
