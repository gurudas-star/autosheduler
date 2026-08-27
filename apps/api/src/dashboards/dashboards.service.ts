import { Injectable } from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AGENCY_WIDE_ROLES, CLIENT_MANAGER_ROLES } from '../common/roles';

@Injectable()
export class DashboardsService {
  constructor(private readonly prisma: PrismaService) {}

  async me(agencyId: string, userId: string, role: AgencyRole) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, agencyId },
      select: { id: true, name: true, email: true, role: true },
    });
    const workspaceIds = await this.accessibleWorkspaceIds(
      agencyId,
      userId,
      role,
    );

    const base = {
      role,
      user,
      generatedAt: new Date().toISOString(),
      workspaceCount: workspaceIds.length,
    };

    if (role === 'owner' || role === 'admin') {
      return { ...base, dashboard: await this.admin(agencyId, workspaceIds) };
    }
    if (role === 'account_manager' || role === 'manager') {
      return {
        ...base,
        dashboard: await this.accountManager(agencyId, userId, workspaceIds),
      };
    }
    if (role === 'content' || role === 'creator') {
      return {
        ...base,
        dashboard: await this.content(agencyId, userId, workspaceIds),
      };
    }
    if (role === 'creative') {
      return {
        ...base,
        dashboard: await this.creative(agencyId, userId, workspaceIds),
      };
    }
    if (role === 'qa') {
      return { ...base, dashboard: await this.qa(agencyId, workspaceIds) };
    }
    if (role === 'publisher') {
      return {
        ...base,
        dashboard: await this.publisher(agencyId, workspaceIds),
      };
    }
    return {
      ...base,
      dashboard: await this.admin(agencyId, workspaceIds),
    };
  }

  private async admin(agencyId: string, workspaceIds: string[]) {
    const [
      clients,
      contentOpen,
      tasksOpen,
      queuePending,
      failedPublishes,
      aiReviews,
      team,
    ] = await Promise.all([
      this.prisma.workspace.count({
        where: { agencyId, status: 'active' },
      }),
      this.prisma.contentItem.count({
        where: {
          agencyId,
          statusKey: { notIn: ['COMPLETED', 'PUBLISHED'] },
        },
      }),
      this.prisma.workflowTask.count({
        where: {
          agencyId,
          status: { in: ['BACKLOG', 'IN_PROGRESS', 'REVIEW', 'REWORK'] },
        },
      }),
      this.prisma.publishingQueueItem.count({
        where: {
          agencyId,
          status: { in: ['pending', 'scheduled', 'publishing'] },
        },
      }),
      this.prisma.post.count({
        where: {
          workspaceId: { in: workspaceIds.length ? workspaceIds : ['__none__'] },
          status: 'failed',
        },
      }),
      this.prisma.aiReview.count({
        where: { agencyId, status: 'completed' },
      }),
      this.prisma.user.groupBy({
        by: ['role'],
        where: { agencyId },
        _count: { _all: true },
      }),
    ]);

    return {
      type: 'admin',
      counts: {
        activeClients: clients,
        openContent: contentOpen,
        openWorkflowTasks: tasksOpen,
        publishingQueue: queuePending,
        failedPublishes,
        aiReviewsCompleted: aiReviews,
      },
      teamByRole: team.map((t) => ({
        role: t.role,
        count: t._count._all,
      })),
    };
  }

  private async accountManager(
    agencyId: string,
    userId: string,
    workspaceIds: string[],
  ) {
    const ids = workspaceIds.length ? workspaceIds : ['__none__'];
    const [
      myClients,
      awaitingClient,
      rework,
      readyToPublish,
      recentDecisions,
    ] = await Promise.all([
      this.prisma.workspace.count({
        where: {
          agencyId,
          id: { in: ids },
          OR: [{ accountManagerUserId: userId }, { id: { in: ids } }],
        },
      }),
      this.prisma.contentItem.count({
        where: {
          agencyId,
          workspaceId: { in: ids },
          statusKey: { contains: 'CLIENT' },
        },
      }),
      this.prisma.contentItem.count({
        where: {
          agencyId,
          workspaceId: { in: ids },
          statusKey: { startsWith: 'REWORK' },
        },
      }),
      this.prisma.contentItem.count({
        where: {
          agencyId,
          workspaceId: { in: ids },
          statusKey: 'READY_TO_PUBLISH',
        },
      }),
      this.prisma.approvalDecision.findMany({
        where: { agencyId },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          node: { select: { key: true, name: true } },
          instance: {
            select: {
              contentItem: { select: { id: true, title: true } },
            },
          },
        },
      }),
    ]);

    return {
      type: 'account_manager',
      counts: {
        clients: myClients,
        awaitingClient,
        rework,
        readyToPublish,
      },
      recentDecisions: recentDecisions.map((d) => ({
        id: d.id,
        decision: d.decision,
        node: d.node.name,
        contentTitle: d.instance.contentItem.title,
        contentItemId: d.instance.contentItem.id,
        createdAt: d.createdAt,
      })),
    };
  }

  private async content(
    agencyId: string,
    userId: string,
    workspaceIds: string[],
  ) {
    const ids = workspaceIds.length ? workspaceIds : ['__none__'];
    const [mine, drafts, dueSoon, myTasks] = await Promise.all([
      this.prisma.contentItem.count({
        where: { agencyId, assignedContentUserId: userId },
      }),
      this.prisma.contentItem.count({
        where: {
          agencyId,
          assignedContentUserId: userId,
          statusKey: { in: ['DRAFT', 'CONTENT'] },
        },
      }),
      this.prisma.contentItem.findMany({
        where: {
          agencyId,
          assignedContentUserId: userId,
          dueAt: {
            lte: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            gte: new Date(),
          },
        },
        select: {
          id: true,
          title: true,
          dueAt: true,
          statusKey: true,
          workspace: { select: { clientName: true } },
        },
        orderBy: { dueAt: 'asc' },
        take: 10,
      }),
      this.prisma.workflowTask.findMany({
        where: {
          agencyId,
          assignedUserId: userId,
          status: { in: ['BACKLOG', 'IN_PROGRESS', 'REWORK'] },
          instance: { workspaceId: { in: ids } },
        },
        take: 10,
        orderBy: { dueAt: 'asc' },
        include: {
          node: { select: { key: true, name: true } },
          instance: {
            select: {
              contentItem: { select: { id: true, title: true } },
            },
          },
        },
      }),
    ]);

    return {
      type: 'content',
      counts: { assigned: mine, drafts },
      dueSoon,
      tasks: myTasks.map((t) => ({
        id: t.id,
        status: t.status,
        dueAt: t.dueAt,
        node: t.node.name,
        contentTitle: t.instance.contentItem.title,
        contentItemId: t.instance.contentItem.id,
      })),
    };
  }

  private async creative(
    agencyId: string,
    userId: string,
    workspaceIds: string[],
  ) {
    const [assigned, needsRework, latest] = await Promise.all([
      this.prisma.creativeTask.count({
        where: {
          assignedUserId: userId,
          contentItem: { agencyId },
          status: { in: ['draft', 'submitted', 'rejected'] },
        },
      }),
      this.prisma.creativeTask.count({
        where: {
          assignedUserId: userId,
          contentItem: { agencyId },
          status: 'rejected',
        },
      }),
      this.prisma.creativeTask.findMany({
        where: {
          assignedUserId: userId,
          contentItem: {
            agencyId,
            ...(workspaceIds.length
              ? { workspaceId: { in: workspaceIds } }
              : {}),
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 10,
        include: {
          contentItem: {
            select: {
              id: true,
              title: true,
              statusKey: true,
              workspace: { select: { clientName: true } },
            },
          },
          currentVersion: {
            select: { versionNumber: true, reviewStatus: true, fileName: true },
          },
        },
      }),
    ]);

    return {
      type: 'creative',
      counts: { openTasks: assigned, changesRequested: needsRework },
      tasks: latest.map((t) => ({
        id: t.id,
        status: t.status,
        contentItemId: t.contentItem.id,
        title: t.contentItem.title,
        clientName: t.contentItem.workspace.clientName,
        version: t.currentVersion?.versionNumber ?? null,
        reviewStatus: t.currentVersion?.reviewStatus ?? null,
      })),
    };
  }

  private async qa(agencyId: string, workspaceIds: string[]) {
    const ids = workspaceIds.length ? workspaceIds : ['__none__'];
    const [pendingQa, recentReviews, failedAi] = await Promise.all([
      this.prisma.workflowTask.count({
        where: {
          agencyId,
          status: { in: ['BACKLOG', 'IN_PROGRESS', 'REVIEW'] },
          node: { type: { in: ['QA', 'APPROVAL'] } },
        },
      }),
      this.prisma.aiReview.findMany({
        where: { agencyId, workspaceId: { in: ids } },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: {
          id: true,
          score: true,
          summary: true,
          status: true,
          contentItemId: true,
          createdAt: true,
        },
      }),
      this.prisma.aiReview.count({
        where: { agencyId, status: 'failed' },
      }),
    ]);

    return {
      type: 'qa',
      counts: { pendingReviewTasks: pendingQa, failedAiReviews: failedAi },
      recentAiReviews: recentReviews,
    };
  }

  private async publisher(agencyId: string, workspaceIds: string[]) {
    const ids = workspaceIds.length ? workspaceIds : ['__none__'];
    const [pending, scheduled, failed, queue] = await Promise.all([
      this.prisma.publishingQueueItem.count({
        where: { agencyId, status: 'pending' },
      }),
      this.prisma.publishingQueueItem.count({
        where: { agencyId, status: 'scheduled' },
      }),
      this.prisma.publishingQueueItem.count({
        where: { agencyId, status: 'failed' },
      }),
      this.prisma.publishingQueueItem.findMany({
        where: {
          agencyId,
          status: { in: ['pending', 'scheduled', 'failed'] },
          workspaceId: { in: ids },
        },
        orderBy: [{ status: 'asc' }, { scheduledAt: 'asc' }],
        take: 15,
        include: {
          contentItem: { select: { id: true, title: true } },
          workspace: { select: { clientName: true } },
          socialAccount: { select: { platform: true, displayName: true } },
        },
      }),
    ]);

    return {
      type: 'publisher',
      counts: { pending, scheduled, failed },
      queue: queue.map((q) => ({
        id: q.id,
        status: q.status,
        platform: q.platform,
        scheduledAt: q.scheduledAt,
        title: q.contentItem.title,
        contentItemId: q.contentItem.id,
        clientName: q.workspace.clientName,
        account: q.socialAccount.displayName,
      })),
    };
  }

  private async accessibleWorkspaceIds(
    agencyId: string,
    userId: string,
    role: AgencyRole,
  ) {
    if (AGENCY_WIDE_ROLES.includes(role) || CLIENT_MANAGER_ROLES.includes(role)) {
      const rows = await this.prisma.workspace.findMany({
        where: { agencyId },
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    if (role === 'account_manager') {
      const rows = await this.prisma.workspace.findMany({
        where: {
          agencyId,
          OR: [
            { accountManagerUserId: userId },
            { members: { some: { userId } } },
          ],
        },
        select: { id: true },
      });
      return rows.map((r) => r.id);
    }
    const rows = await this.prisma.workspaceMember.findMany({
      where: { userId, workspace: { agencyId } },
      select: { workspaceId: true },
    });
    return rows.map((r) => r.workspaceId);
  }
}
