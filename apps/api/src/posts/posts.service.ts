import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgencyRole, PostStatus } from '@prisma/client';
import { BulkCreatePostsInput, CreatePostInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { QueueService } from '../queue/queue.service';
import { ApprovalsService } from '../approvals/approvals.service';
import { AGENCY_WIDE_ROLES } from '../common/roles';

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly queues: QueueService,
    private readonly approvals: ApprovalsService,
  ) {}

  private webUrl() {
    return process.env.WEB_URL ?? 'http://localhost:3000';
  }

  private approvalLinks(token: string) {
    return {
      approveUrl: `${this.webUrl()}/approve/${token}`,
      portalUrl: `${this.webUrl()}/client/login`,
    };
  }

  private chainFor(workspace: { approvalChainJson?: unknown }) {
    return this.approvals.parseChain(workspace.approvalChainJson);
  }

  private async clientEmailFor(workspaceId: string, fallback?: string) {
    if (fallback?.trim()) return fallback.trim();
    const clientUser = await this.prisma.clientUser.findFirst({
      where: { workspaceId },
      orderBy: { createdAt: 'asc' },
    });
    return clientUser?.email ?? 'portal@client.local';
  }

  private async ensureChainReady(
    workspaceId: string,
    chain: string[],
  ) {
    if (!chain.includes('client')) return;
    const clientCount = await this.prisma.clientUser.count({
      where: { workspaceId },
    });
    if (clientCount === 0) {
      throw new BadRequestException(
        'Create a Client login before approval chains that include the client step',
      );
    }
  }

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.post.findMany({
      where: { workspaceId },
      include: {
        targets: {
          select: {
            id: true,
            platform: true,
            caption: true,
            hashtags: true,
            publishStatus: true,
            permalink: true,
            error: true,
            socialAccountId: true,
          },
        },
        mediaAsset: true,
        approvals: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async accessibleWorkspaceIds(
    agencyId: string,
    userId: string,
    role: AgencyRole,
  ) {
    if (AGENCY_WIDE_ROLES.includes(role)) {
      const rows = await this.prisma.workspace.findMany({
        where: { agencyId },
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    const rows = await this.prisma.workspace.findMany({
      where: { agencyId, members: { some: { userId } } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async calendar(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    from: string,
    to: string,
    workspaceId?: string,
    opts?: {
      platform?: string;
      status?: string;
      workflowStatus?: string;
    },
  ) {
    let workspaceIds = await this.accessibleWorkspaceIds(
      agencyId,
      userId,
      role,
    );
    if (workspaceId) {
      await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
      workspaceIds = workspaceIds.filter((id) => id === workspaceId);
    }
    if (!workspaceIds.length) return [];

    const rows = await this.prisma.post.findMany({
      where: {
        workspaceId: { in: workspaceIds },
        scheduledAt: {
          gte: new Date(from),
          lte: new Date(to),
        },
        status: opts?.status
          ? (opts.status as PostStatus)
          : {
              in: [
                'scheduled',
                'publishing',
                'published',
                'pending_approval',
                'failed',
              ],
            },
        ...(opts?.platform
          ? { targets: { some: { platform: opts.platform as never } } }
          : {}),
        ...(opts?.workflowStatus
          ? {
              contentItems: {
                some: { statusKey: opts.workflowStatus },
              },
            }
          : {}),
      },
      include: {
        workspace: { select: { id: true, clientName: true } },
        targets: {
          select: {
            id: true,
            platform: true,
            caption: true,
            publishStatus: true,
          },
        },
        mediaAsset: {
          select: { id: true, storageKey: true, storageUrl: true, mimeType: true },
        },
        contentItems: {
          select: { id: true, title: true, statusKey: true },
          take: 1,
        },
      },
      orderBy: { scheduledAt: 'asc' },
    });

    return rows.map((r) => ({
      ...r,
      workflowStatus: r.contentItems[0]?.statusKey ?? null,
      contentItemId: r.contentItems[0]?.id ?? null,
    }));
  }

  async bulkCreate(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: BulkCreatePostsInput,
  ) {
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );

    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        id: { in: input.socialAccountIds },
        workspaceId: input.workspaceId,
        status: { in: ['connected', 'expiring'] },
      },
    });
    if (accounts.length !== input.socialAccountIds.length) {
      throw new BadRequestException(
        'Select connected social accounts for this workspace',
      );
    }

    const media = await this.prisma.mediaAsset.findMany({
      where: {
        id: { in: input.mediaAssetIds },
        workspaceId: input.workspaceId,
      },
    });
    if (media.length !== input.mediaAssetIds.length) {
      throw new BadRequestException('One or more media assets were not found');
    }

    const chain = this.chainFor(workspace);
    const wantsApproval =
      (input.submitForApproval ?? true) && workspace.requiresApproval;
    if (wantsApproval) {
      await this.ensureChainReady(input.workspaceId, chain);
    }

    const start = new Date(input.startAt);
    const created: Array<{
      id: string;
      status: PostStatus;
      scheduledAt: Date;
    }> = [];
    for (let i = 0; i < input.mediaAssetIds.length; i++) {
      const when = new Date(start);
      when.setDate(when.getDate() + i * input.intervalDays);
      if (input.hourLocal !== undefined) {
        when.setHours(input.hourLocal, 0, 0, 0);
      }

      const status: PostStatus = wantsApproval
        ? 'pending_approval'
        : 'scheduled';

      const post = await this.prisma.post.create({
        data: {
          workspaceId: input.workspaceId,
          mediaAssetId: input.mediaAssetIds[i],
          status,
          scheduledAt: when,
          createdById: userId,
          targets: {
            create: accounts.map((a) => ({
              socialAccountId: a.id,
              platform: a.platform,
              caption: input.masterCaption,
              hashtags: input.hashtags,
            })),
          },
        },
      });

      if (status === 'pending_approval') {
        await this.approvals.startChain({
          postId: post.id,
          workspaceId: input.workspaceId,
          chain,
          clientEmail: await this.clientEmailFor(input.workspaceId),
        });
      } else {
        await this.queues.removePublishJob(post.id);
        await this.queues.enqueuePublish(
          {
            postId: post.id,
            agencyId,
            workspaceId: post.workspaceId,
          },
          when,
        );
      }
      created.push({ id: post.id, status, scheduledAt: when });
    }

    await this.prisma.auditLog.create({
      data: {
        agencyId,
        actorUserId: userId,
        action: 'posts.bulk_created',
        entity: 'workspace',
        entityId: input.workspaceId,
        metadata: { count: created.length },
      },
    });

    return { created, count: created.length };
  }

  async get(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    postId: string,
  ) {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      include: {
        workspace: true,
        targets: true,
        mediaAsset: true,
        approvals: { include: { comments: true }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!post || post.workspace.agencyId !== agencyId) {
      throw new NotFoundException('Post not found');
    }
    await this.workspaces.assertAccess(
      agencyId,
      post.workspaceId,
      userId,
      role,
    );
    const latest = post.approvals[0];
    return {
      ...post,
      links: latest
        ? this.approvalLinks(latest.token)
        : { approveUrl: null, portalUrl: `${this.webUrl()}/client/login` },
    };
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreatePostInput,
  ) {
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );

    if (!input.targets.some((t) => t.caption?.trim())) {
      throw new BadRequestException('Add a caption for at least one platform');
    }

    const accountIds = input.targets.map((t) => t.socialAccountId);
    const accounts = await this.prisma.socialAccount.findMany({
      where: {
        id: { in: accountIds },
        workspaceId: input.workspaceId,
        status: { in: ['connected', 'expiring'] },
      },
    });
    if (accounts.length !== accountIds.length) {
      throw new BadRequestException(
        'Connect social accounts first (use Stub buttons on Accounts page)',
      );
    }

    const chain = this.chainFor(workspace);
    let status: PostStatus = 'draft';
    const wantsSchedule = Boolean(input.scheduledAt);
    const wantsApproval =
      input.submitForApproval ||
      (workspace.requiresApproval && wantsSchedule);

    if (wantsApproval && workspace.requiresApproval) {
      await this.ensureChainReady(input.workspaceId, chain);
      status = 'pending_approval';
    } else if (wantsSchedule) {
      status = 'scheduled';
    }

    const post = await this.prisma.post.create({
      data: {
        workspaceId: input.workspaceId,
        mediaAssetId: input.mediaAssetId,
        contentFormat: input.contentFormat ?? 'reel',
        status,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        createdById: userId,
        targets: {
          create: input.targets.map((t) => ({
            socialAccountId: t.socialAccountId,
            platform: t.platform,
            caption: t.caption,
            hashtags: t.hashtags,
            firstComment: t.firstComment,
          })),
        },
      },
      include: { targets: true },
    });

    let links = {
      approveUrl: null as string | null,
      portalUrl: `${this.webUrl()}/client/login`,
    };

    if (status === 'pending_approval') {
      const approval = await this.approvals.startChain({
        postId: post.id,
        workspaceId: input.workspaceId,
        chain,
        clientEmail: await this.clientEmailFor(
          input.workspaceId,
          input.reviewerEmail,
        ),
      });
      links = this.approvalLinks(approval.token);
    }

    if (status === 'scheduled' && post.scheduledAt) {
      await this.queues.removePublishJob(post.id);
      await this.queues.enqueuePublish(
        {
          postId: post.id,
          agencyId,
          workspaceId: post.workspaceId,
        },
        post.scheduledAt,
      );
    }

    await this.prisma.auditLog.create({
      data: {
        agencyId,
        actorUserId: userId,
        action: 'post.created',
        entity: 'post',
        entityId: post.id,
        metadata: { status },
      },
    });

    const full = await this.get(agencyId, userId, role, post.id);
    return { ...full, links };
  }

  async schedule(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    postId: string,
    scheduledAt: string,
  ) {
    const post = await this.get(agencyId, userId, role, postId);
    if (post.workspace.requiresApproval && post.status !== 'scheduled') {
      const approved = post.approvals.some((a) => a.status === 'approved');
      if (!approved) {
        throw new BadRequestException(
          'This workspace requires client approval before scheduling',
        );
      }
    }
    if (!['draft', 'failed', 'scheduled'].includes(post.status)) {
      throw new BadRequestException(
        'Post cannot be scheduled from current status',
      );
    }
    const when = new Date(scheduledAt);
    const updated = await this.prisma.post.update({
      where: { id: postId },
      data: { status: 'scheduled', scheduledAt: when },
    });
    await this.queues.removePublishJob(postId);
    await this.queues.enqueuePublish(
      { postId, agencyId, workspaceId: post.workspaceId },
      when,
    );
    return updated;
  }

  async submitForApproval(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    postId: string,
    reviewerEmail?: string,
  ) {
    const post = await this.get(agencyId, userId, role, postId);
    if (post.status !== 'draft' && post.status !== 'failed') {
      throw new BadRequestException('Only drafts can be submitted for approval');
    }
    const chain = this.chainFor(post.workspace);
    await this.ensureChainReady(post.workspaceId, chain);
    await this.prisma.post.update({
      where: { id: postId },
      data: { status: 'pending_approval' },
    });
    const approval = await this.approvals.startChain({
      postId,
      workspaceId: post.workspaceId,
      chain,
      clientEmail: await this.clientEmailFor(post.workspaceId, reviewerEmail),
    });
    return {
      approvalId: approval.id,
      stepRole: approval.stepRole,
      chain,
      ...this.approvalLinks(approval.token),
      expiresAt: approval.expiresAt,
    };
  }
}

