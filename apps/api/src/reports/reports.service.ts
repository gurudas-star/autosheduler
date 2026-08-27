import { Injectable } from '@nestjs/common';
import { AgencyRole, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { AGENCY_WIDE_ROLES } from '../common/roles';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly analytics: AnalyticsService,
  ) {}

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.clientReport.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async generateMonthly(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    const workspace = await this.workspaces.assertAccess(
      agencyId,
      workspaceId,
      userId,
      role,
    );
    const advanced = await this.analytics.advanced(
      agencyId,
      userId,
      role,
      workspaceId,
    );
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), 1);
    const title = `${workspace.clientName} · ${start.toLocaleString('en', { month: 'long', year: 'numeric' })}`;

    return this.prisma.clientReport.create({
      data: {
        workspaceId,
        title,
        periodStart: start,
        periodEnd: end,
        summaryJson: {
          ...advanced,
          generatedAt: new Date().toISOString(),
          clientName: workspace.clientName,
          packageName: workspace.packageName,
        } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async get(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const report = await this.prisma.clientReport.findUnique({
      where: { id },
      include: { workspace: true },
    });
    if (!report || report.workspace.agencyId !== agencyId) {
      return null;
    }
    await this.workspaces.assertAccess(
      agencyId,
      report.workspaceId,
      userId,
      role,
    );
    return report;
  }

  async productivity(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    days = 30,
  ) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const workspaceIds = await this.scopeWorkspaceIds(agencyId, userId, role);
    const whereBase = {
      agencyId,
      ...(workspaceIds ? { workspaceId: { in: workspaceIds } } : {}),
    };

    const [byStatus, created, completedTasks, decisions] = await Promise.all([
      this.prisma.contentItem.groupBy({
        by: ['statusKey'],
        where: whereBase,
        _count: { _all: true },
      }),
      this.prisma.contentItem.count({
        where: { ...whereBase, createdAt: { gte: since } },
      }),
      this.prisma.workflowTask.count({
        where: {
          agencyId,
          status: 'COMPLETED',
          completedAt: { gte: since },
          ...(workspaceIds
            ? { instance: { workspaceId: { in: workspaceIds } } }
            : {}),
        },
      }),
      this.prisma.approvalDecision.count({
        where: { agencyId, createdAt: { gte: since } },
      }),
    ]);

    return {
      days,
      createdContent: created,
      completedTasks,
      decisions,
      byStatus: byStatus.map((r) => ({
        statusKey: r.statusKey,
        count: r._count._all,
      })),
    };
  }

  async approvals(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    days = 30,
  ) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const [byDecision, recent] = await Promise.all([
      this.prisma.approvalDecision.groupBy({
        by: ['decision'],
        where: { agencyId, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.approvalDecision.findMany({
        where: { agencyId, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: {
          node: { select: { key: true, name: true, type: true } },
          actorUser: { select: { id: true, name: true, role: true } },
          instance: {
            select: {
              contentItem: {
                select: { id: true, title: true, workspaceId: true },
              },
            },
          },
        },
      }),
    ]);

    return {
      days,
      byDecision: byDecision.map((d) => ({
        decision: d.decision,
        count: d._count._all,
      })),
      recent: recent.map((r) => ({
        id: r.id,
        decision: r.decision,
        reason: r.reason,
        node: r.node.name,
        actor: r.actorUser?.name ?? 'client',
        contentItemId: r.instance.contentItem.id,
        title: r.instance.contentItem.title,
        createdAt: r.createdAt,
      })),
    };
  }

  async publishing(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    days = 30,
  ) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const workspaceIds = await this.scopeWorkspaceIds(agencyId, userId, role);
    const wsFilter = workspaceIds
      ? { workspaceId: { in: workspaceIds } }
      : {};

    const [byStatus, byPlatform, recent] = await Promise.all([
      this.prisma.publishingQueueItem.groupBy({
        by: ['status'],
        where: { agencyId, ...wsFilter },
        _count: { _all: true },
      }),
      this.prisma.publishingQueueItem.groupBy({
        by: ['platform'],
        where: { agencyId, ...wsFilter, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.publishingQueueItem.findMany({
        where: { agencyId, ...wsFilter, updatedAt: { gte: since } },
        orderBy: { updatedAt: 'desc' },
        take: 25,
        include: {
          contentItem: { select: { id: true, title: true } },
          workspace: { select: { clientName: true } },
        },
      }),
    ]);

    return {
      days,
      byStatus: byStatus.map((s) => ({
        status: s.status,
        count: s._count._all,
      })),
      byPlatform: byPlatform.map((p) => ({
        platform: p.platform,
        count: p._count._all,
      })),
      recent: recent.map((r) => ({
        id: r.id,
        status: r.status,
        platform: r.platform,
        title: r.contentItem.title,
        clientName: r.workspace.clientName,
        publishedUrl: r.publishedUrl,
        updatedAt: r.updatedAt,
      })),
    };
  }

  async team(agencyId: string, _userId: string, _role: AgencyRole, days = 30) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const users = await this.prisma.user.findMany({
      where: { agencyId },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    });

    const [tasksCompleted, contentOwned, decisionsMade] = await Promise.all([
      this.prisma.workflowTask.groupBy({
        by: ['assignedUserId'],
        where: {
          agencyId,
          status: 'COMPLETED',
          completedAt: { gte: since },
          assignedUserId: { not: null },
        },
        _count: { _all: true },
      }),
      this.prisma.contentItem.groupBy({
        by: ['assignedContentUserId'],
        where: {
          agencyId,
          assignedContentUserId: { not: null },
          updatedAt: { gte: since },
        },
        _count: { _all: true },
      }),
      this.prisma.approvalDecision.groupBy({
        by: ['actorUserId'],
        where: {
          agencyId,
          createdAt: { gte: since },
          actorUserId: { not: null },
        },
        _count: { _all: true },
      }),
    ]);

    const taskMap = new Map(
      tasksCompleted.map((t) => [t.assignedUserId!, t._count._all]),
    );
    const contentMap = new Map(
      contentOwned.map((c) => [c.assignedContentUserId!, c._count._all]),
    );
    const decisionMap = new Map(
      decisionsMade.map((d) => [d.actorUserId!, d._count._all]),
    );

    return {
      days,
      members: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        tasksCompleted: taskMap.get(u.id) ?? 0,
        contentTouched: contentMap.get(u.id) ?? 0,
        decisions: decisionMap.get(u.id) ?? 0,
      })),
    };
  }

  private async scopeWorkspaceIds(
    agencyId: string,
    userId: string,
    role: AgencyRole,
  ): Promise<string[] | null> {
    if (AGENCY_WIDE_ROLES.includes(role)) return null;
    const list = await this.workspaces.list(agencyId, userId, role);
    return list.map((w) => w.id);
  }
}
