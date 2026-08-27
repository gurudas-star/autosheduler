import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import {
  ApprovalDecisionInput,
  ClientCreateCommentInput,
  ClientJwtPayload,
  ClientLoginInput,
  ClientWorkflowDecideInput,
  CreateClientUserInput,
} from '@agencyflow/shared';
import { AgencyRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { ApprovalsService } from '../approvals/approvals.service';
import { WorkflowEngineService } from '../workflow/workflow-engine.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class ClientPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly workspaces: WorkspacesService,
    private readonly approvals: ApprovalsService,
    private readonly engine: WorkflowEngineService,
    private readonly audit: AuditService,
  ) {}

  async createClientUser(
    agencyId: string,
    actorUserId: string,
    actorRole: AgencyRole,
    workspaceId: string,
    input: CreateClientUserInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      workspaceId,
      actorUserId,
      actorRole,
    );

    const email = input.email.toLowerCase();
    const exists = await this.prisma.clientUser.findUnique({
      where: { workspaceId_email: { workspaceId, email } },
    });
    if (exists) {
      throw new ConflictException('Client user already exists for this email');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await this.prisma.clientUser.create({
      data: {
        workspaceId,
        email,
        name: input.name,
        passwordHash,
      },
    });

    await this.audit.write({
      agencyId,
      actorUserId,
      action: 'client_user.created',
      entity: 'client_user',
      entityId: user.id,
      after: { email, workspaceId },
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      workspaceId: user.workspaceId,
      portalUrl: `${process.env.WEB_URL ?? 'http://localhost:3000'}/client/login`,
    };
  }

  async listClientUsers(
    agencyId: string,
    actorUserId: string,
    actorRole: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      workspaceId,
      actorUserId,
      actorRole,
    );
    return this.prisma.clientUser.findMany({
      where: { workspaceId },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async login(input: ClientLoginInput) {
    const email = input.email.toLowerCase();
    const user = await this.prisma.clientUser.findFirst({
      where: {
        email,
        ...(input.workspaceId ? { workspaceId: input.workspaceId } : {}),
      },
      include: {
        workspace: { select: { id: true, clientName: true, agencyId: true } },
      },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload: ClientJwtPayload = {
      sub: user.id,
      email: user.email,
      agencyId: user.workspace.agencyId,
      workspaceId: user.workspaceId,
      type: 'client',
      name: user.name,
    };
    const accessToken = await this.jwt.signAsync(payload);
    return {
      accessToken,
      client: {
        id: user.id,
        email: user.email,
        name: user.name,
        workspaceId: user.workspaceId,
        workspaceName: user.workspace.clientName,
      },
    };
  }

  /** Restricted dashboard — no internal team roster */
  async dashboard(client: ClientJwtPayload) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: client.workspaceId },
      select: {
        id: true,
        clientName: true,
        packageName: true,
        agency: {
          select: { name: true, brandingJson: true, showPoweredBy: true },
        },
      },
    });

    const [
      pendingLegacy,
      pendingWorkflow,
      approvedWorkflow,
      upcoming,
      published,
    ] = await Promise.all([
      this.prisma.approvalRequest.count({
        where: {
          status: 'pending',
          stepRole: 'client',
          post: { workspaceId: client.workspaceId },
        },
      }),
      this.prisma.workflowInstance.count({
        where: {
          workspaceId: client.workspaceId,
          status: 'RUNNING',
          currentNode: { type: 'CLIENT_APPROVAL' },
        },
      }),
      this.prisma.approvalDecision.count({
        where: {
          decision: 'APPROVE',
          instance: { workspaceId: client.workspaceId },
          node: { type: 'CLIENT_APPROVAL' },
        },
      }),
      this.prisma.post.findMany({
        where: {
          workspaceId: client.workspaceId,
          status: { in: ['scheduled', 'pending_approval'] },
        },
        select: {
          id: true,
          status: true,
          scheduledAt: true,
          contentFormat: true,
          targets: { select: { platform: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 10,
      }),
      this.prisma.post.findMany({
        where: { workspaceId: client.workspaceId, status: 'published' },
        select: {
          id: true,
          status: true,
          updatedAt: true,
          contentFormat: true,
          targets: {
            select: { platform: true, permalink: true, publishedAt: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
    ]);

    return {
      client: { name: client.name, email: client.email },
      workspace: {
        id: workspace?.id,
        clientName: workspace?.clientName,
        packageName: workspace?.packageName,
        agency: workspace?.agency,
      },
      counts: {
        pendingApprovals: pendingLegacy + pendingWorkflow,
        pendingWorkflow,
        pendingLegacyPosts: pendingLegacy,
        approvedByClient: approvedWorkflow,
        upcomingPosts: upcoming.length,
        publishedPosts: published.length,
      },
      pending: await this.listPendingContent(client),
      approved: await this.listApprovedContent(client),
      upcoming,
      published,
    };
  }

  async listPendingContent(client: ClientJwtPayload) {
    const rows = await this.prisma.workflowInstance.findMany({
      where: {
        workspaceId: client.workspaceId,
        status: 'RUNNING',
        currentNode: { type: 'CLIENT_APPROVAL' },
      },
      include: {
        currentNode: { select: { id: true, key: true, name: true, type: true } },
        contentItem: {
          include: {
            currentVersion: true,
            creativeTasks: {
              include: { currentVersion: true },
              take: 1,
              orderBy: { createdAt: 'asc' },
            },
            campaign: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((r) => this.toClientContentSummary(r.contentItem, r));
  }

  async listApprovedContent(client: ClientJwtPayload) {
    const decisions = await this.prisma.approvalDecision.findMany({
      where: {
        decision: 'APPROVE',
        node: { type: 'CLIENT_APPROVAL' },
        instance: { workspaceId: client.workspaceId },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        instance: {
          include: {
            contentItem: {
              include: {
                currentVersion: true,
                campaign: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });
    return decisions.map((d) => ({
      contentItemId: d.instance.contentItemId,
      title: d.instance.contentItem.title,
      platform: d.instance.contentItem.platform,
      statusKey: d.instance.contentItem.statusKey,
      campaign: d.instance.contentItem.campaign,
      caption: d.instance.contentItem.currentVersion?.caption ?? '',
      decidedAt: d.createdAt,
      decisionId: d.id,
    }));
  }

  async getContent(client: ClientJwtPayload, contentId: string) {
    const item = await this.prisma.contentItem.findFirst({
      where: { id: contentId, workspaceId: client.workspaceId },
      include: {
        currentVersion: true,
        campaign: { select: { id: true, name: true } },
        creativeTasks: {
          include: {
            currentVersion: true,
            versions: {
              orderBy: { versionNumber: 'desc' },
              take: 5,
              select: {
                id: true,
                versionNumber: true,
                fileName: true,
                mimeType: true,
                storageUrl: true,
                reviewStatus: true,
                createdAt: true,
              },
            },
          },
          take: 1,
          orderBy: { createdAt: 'asc' },
        },
        workflowInstance: {
          include: {
            currentNode: true,
            definition: {
              include: {
                nodes: {
                  where: { allowClientVisibility: true },
                  orderBy: { sortOrder: 'asc' },
                  select: { key: true, name: true, type: true, sortOrder: true },
                },
              },
            },
          },
        },
      },
    });
    if (!item) throw new NotFoundException('Content not found');

    const comments = await this.prisma.comment.findMany({
      where: {
        agencyId: client.agencyId,
        entityType: 'content_item',
        entityId: contentId,
        visibility: 'client',
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        body: true,
        visibility: true,
        createdAt: true,
        parentId: true,
        authorClientUserId: true,
        author: { select: { id: true, name: true } },
      },
    });

    // Hard guarantee: never include visibility=internal in payload
    if (comments.some((c) => (c as { visibility: string }).visibility !== 'client')) {
      throw new ForbiddenException('Internal comment leak prevented');
    }

    const awaitingClient =
      item.workflowInstance?.currentNode.type === 'CLIENT_APPROVAL';

    return {
      id: item.id,
      title: item.title,
      topic: item.topic,
      type: item.type,
      platform: item.platform,
      statusKey: item.statusKey,
      campaign: item.campaign,
      awaitingClientDecision: awaitingClient,
      caption: item.currentVersion?.caption ?? '',
      description: item.currentVersion?.description ?? '',
      copy: item.currentVersion?.copy ?? '',
      cta: item.currentVersion?.cta ?? '',
      hashtags: item.currentVersion?.hashtags ?? '',
      contentVersion: item.currentVersion
        ? {
            id: item.currentVersion.id,
            versionNumber: item.currentVersion.versionNumber,
          }
        : null,
      creative: item.creativeTasks[0]
        ? {
            id: item.creativeTasks[0].id,
            current: item.creativeTasks[0].currentVersion
              ? {
                  id: item.creativeTasks[0].currentVersion.id,
                  versionNumber:
                    item.creativeTasks[0].currentVersion.versionNumber,
                  fileName: item.creativeTasks[0].currentVersion.fileName,
                  mimeType: item.creativeTasks[0].currentVersion.mimeType,
                  storageUrl: item.creativeTasks[0].currentVersion.storageUrl,
                  reviewStatus:
                    item.creativeTasks[0].currentVersion.reviewStatus,
                }
              : null,
            recentVersions: item.creativeTasks[0].versions,
          }
        : null,
      workflow: item.workflowInstance
        ? {
            instanceId: item.workflowInstance.id,
            currentNode: {
              key: item.workflowInstance.currentNode.key,
              name: item.workflowInstance.currentNode.name,
              type: item.workflowInstance.currentNode.type,
            },
            clientVisibleSteps: item.workflowInstance.definition.nodes,
          }
        : null,
      comments,
    };
  }

  async decideContent(
    client: ClientJwtPayload,
    contentId: string,
    input: ClientWorkflowDecideInput,
  ) {
    const item = await this.prisma.contentItem.findFirst({
      where: { id: contentId, workspaceId: client.workspaceId },
      include: {
        workflowInstance: { include: { currentNode: true } },
      },
    });
    if (!item?.workflowInstance) {
      throw new NotFoundException('Content not found');
    }
    if (item.workflowInstance.currentNode.type !== 'CLIENT_APPROVAL') {
      throw new BadRequestException('Content is not awaiting client approval');
    }

    const result = await this.engine.transition({
      instanceId: item.workflowInstance.id,
      action: input.decision,
      actor: {
        clientUserId: client.sub,
        role: 'client',
      },
      comment: input.comment,
      reason: input.reason,
      visibility: 'client',
    });

    if (input.comment?.trim()) {
      await this.prisma.comment.create({
        data: {
          agencyId: client.agencyId,
          entityType: 'content_item',
          entityId: contentId,
          authorClientUserId: client.sub,
          body: input.comment.trim(),
          visibility: 'client',
        },
      });
    }

    await this.audit.write({
      agencyId: client.agencyId,
      action: 'client.workflow_decide',
      entity: 'content_item',
      entityId: contentId,
      after: {
        decision: input.decision,
        reason: input.reason,
        clientUserId: client.sub,
      },
    });

    return {
      ok: true,
      decision: input.decision,
      currentNodeKey: result.currentNode.key,
      statusKey: result.contentItem.statusKey,
    };
  }

  async contentHistory(client: ClientJwtPayload, contentId: string) {
    const item = await this.prisma.contentItem.findFirst({
      where: { id: contentId, workspaceId: client.workspaceId },
      select: { id: true, workflowInstance: { select: { id: true } } },
    });
    if (!item) throw new NotFoundException('Content not found');
    if (!item.workflowInstance) {
      return { contentItemId: contentId, decisions: [], comments: [] };
    }

    const [decisions, comments] = await Promise.all([
      this.prisma.approvalDecision.findMany({
        where: {
          instanceId: item.workflowInstance.id,
          // Client sees only client-visible decisions (their approvals / request changes)
          OR: [
            { visibility: 'client' },
            { node: { type: 'CLIENT_APPROVAL' } },
          ],
        },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          decision: true,
          reason: true,
          comment: true,
          visibility: true,
          createdAt: true,
          contentVersionId: true,
          creativeVersionId: true,
          node: { select: { key: true, name: true, type: true } },
          rejection: {
            select: {
              destinationNode: { select: { key: true, name: true } },
            },
          },
        },
      }),
      this.prisma.comment.findMany({
        where: {
          entityType: 'content_item',
          entityId: contentId,
          visibility: 'client',
          deletedAt: null,
        },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          body: true,
          createdAt: true,
          authorClientUserId: true,
        },
      }),
    ]);

    // Strip any accidental internal visibility
    const safeDecisions = decisions.filter((d) => d.visibility === 'client' || d.node.type === 'CLIENT_APPROVAL');

    return {
      contentItemId: contentId,
      decisions: safeDecisions.map((d) => ({
        id: d.id,
        decision: d.decision,
        reason: d.reason,
        comment: d.comment,
        createdAt: d.createdAt,
        node: d.node,
        rejection: d.rejection,
      })),
      comments,
    };
  }

  async listClientComments(
    client: ClientJwtPayload,
    entityType: string,
    entityId: string,
  ) {
    await this.assertClientEntityAccess(client, entityType, entityId);
    return this.prisma.comment.findMany({
      where: {
        agencyId: client.agencyId,
        entityType,
        entityId,
        visibility: 'client',
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        body: true,
        createdAt: true,
        parentId: true,
        authorClientUserId: true,
        author: { select: { id: true, name: true } },
      },
    });
  }

  async createClientComment(
    client: ClientJwtPayload,
    input: ClientCreateCommentInput,
  ) {
    await this.assertClientEntityAccess(
      client,
      input.entityType,
      input.entityId,
    );
    // Always client visibility — cannot create internal
    return this.prisma.comment.create({
      data: {
        agencyId: client.agencyId,
        entityType: input.entityType,
        entityId: input.entityId,
        parentId: input.parentId ?? null,
        authorClientUserId: client.sub,
        body: input.body,
        visibility: 'client',
      },
      select: {
        id: true,
        body: true,
        visibility: true,
        createdAt: true,
        parentId: true,
      },
    });
  }

  /** Legacy Post approvals — comments kept (client-facing chain) but no staff roster */
  async listApprovals(client: ClientJwtPayload) {
    const rows = await this.prisma.approvalRequest.findMany({
      where: {
        stepRole: 'client',
        post: { workspaceId: client.workspaceId },
      },
      include: {
        comments: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, author: true, comment: true, createdAt: true },
        },
        post: {
          select: {
            id: true,
            status: true,
            scheduledAt: true,
            contentFormat: true,
            mediaAsset: {
              select: {
                id: true,
                storageUrl: true,
                thumbnailUrl: true,
                type: true,
                mimeType: true,
              },
            },
            targets: {
              select: {
                id: true,
                platform: true,
                caption: true,
                hashtags: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      createdAt: r.createdAt,
      decidedAt: r.decidedAt,
      expiresAt: r.expiresAt,
      comments: r.comments,
      post: r.post,
    }));
  }

  async getApproval(client: ClientJwtPayload, approvalId: string) {
    const approval = await this.prisma.approvalRequest.findFirst({
      where: {
        id: approvalId,
        post: { workspaceId: client.workspaceId },
      },
      include: {
        comments: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, author: true, comment: true, createdAt: true },
        },
        post: {
          select: {
            id: true,
            status: true,
            scheduledAt: true,
            contentFormat: true,
            mediaAsset: {
              select: {
                id: true,
                storageUrl: true,
                thumbnailUrl: true,
                type: true,
                mimeType: true,
              },
            },
            targets: {
              select: {
                id: true,
                platform: true,
                caption: true,
                hashtags: true,
                firstComment: true,
              },
            },
          },
        },
      },
    });
    if (!approval) {
      throw new NotFoundException('Approval not found');
    }
    return {
      id: approval.id,
      status: approval.status,
      createdAt: approval.createdAt,
      decidedAt: approval.decidedAt,
      expiresAt: approval.expiresAt,
      comments: approval.comments,
      post: approval.post,
    };
  }

  async decide(
    client: ClientJwtPayload,
    approvalId: string,
    input: ApprovalDecisionInput,
  ) {
    return this.approvals.decideById(approvalId, client.workspaceId, {
      ...input,
      author: input.author?.trim() || client.name,
    });
  }

  private toClientContentSummary(
    contentItem: {
      id: string;
      title: string;
      platform: string | null;
      statusKey: string;
      type: string;
      campaign: { id: string; name: string } | null;
      currentVersion: {
        caption: string;
        hashtags: string;
        versionNumber: number;
      } | null;
      creativeTasks: Array<{
        currentVersion: {
          id: string;
          versionNumber: number;
          storageUrl: string | null;
          fileName: string | null;
          mimeType: string | null;
        } | null;
      }>;
    },
    instance: {
      id: string;
      currentNode: { key: string; name: string; type: string };
      updatedAt: Date;
    },
  ) {
    const creative = contentItem.creativeTasks[0]?.currentVersion;
    return {
      id: contentItem.id,
      title: contentItem.title,
      platform: contentItem.platform,
      type: contentItem.type,
      statusKey: contentItem.statusKey,
      campaign: contentItem.campaign,
      caption: contentItem.currentVersion?.caption ?? '',
      hashtags: contentItem.currentVersion?.hashtags ?? '',
      contentVersionNumber: contentItem.currentVersion?.versionNumber ?? null,
      creativePreview: creative
        ? {
            versionNumber: creative.versionNumber,
            storageUrl: creative.storageUrl,
            fileName: creative.fileName,
            mimeType: creative.mimeType,
          }
        : null,
      workflowInstanceId: instance.id,
      currentNode: instance.currentNode,
      updatedAt: instance.updatedAt,
    };
  }

  private async assertClientEntityAccess(
    client: ClientJwtPayload,
    entityType: string,
    entityId: string,
  ) {
    if (entityType === 'content_item') {
      const row = await this.prisma.contentItem.findFirst({
        where: { id: entityId, workspaceId: client.workspaceId },
      });
      if (!row) throw new NotFoundException('Content not found');
      return;
    }
    if (entityType === 'workflow_instance') {
      const row = await this.prisma.workflowInstance.findFirst({
        where: { id: entityId, workspaceId: client.workspaceId },
      });
      if (!row) throw new NotFoundException('Not found');
      return;
    }
    if (entityType === 'creative_version') {
      const row = await this.prisma.creativeVersion.findFirst({
        where: {
          id: entityId,
          creativeTask: {
            contentItem: { workspaceId: client.workspaceId },
          },
        },
      });
      if (!row) throw new NotFoundException('Not found');
      return;
    }
    throw new BadRequestException('Unsupported entityType');
  }
}
