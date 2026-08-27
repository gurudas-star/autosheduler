import { Injectable } from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AGENCY_WIDE_ROLES } from '../common/roles';

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
  ) {}

  async search(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    q: string,
    opts?: { limit?: number },
  ) {
    const query = q.trim();
    if (!query || query.length < 2) {
      return { q: query, content: [], clients: [], posts: [], queue: [] };
    }
    const limit = Math.min(opts?.limit ?? 20, 50);
    const workspaceIds = await this.accessibleWorkspaceIds(
      agencyId,
      userId,
      role,
    );
    if (!workspaceIds.length) {
      return { q: query, content: [], clients: [], posts: [], queue: [] };
    }

    const [content, clients, posts, queue] = await Promise.all([
      this.prisma.contentItem.findMany({
        where: {
          agencyId,
          workspaceId: { in: workspaceIds },
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { topic: { contains: query, mode: 'insensitive' } },
            { statusKey: { contains: query, mode: 'insensitive' } },
            {
              currentVersion: {
                caption: { contains: query, mode: 'insensitive' },
              },
            },
          ],
        },
        take: limit,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          title: true,
          statusKey: true,
          platform: true,
          workspace: { select: { id: true, clientName: true } },
        },
      }),
      this.prisma.workspace.findMany({
        where: {
          agencyId,
          id: { in: workspaceIds },
          OR: [
            { clientName: { contains: query, mode: 'insensitive' } },
            { industry: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: limit,
        select: {
          id: true,
          clientName: true,
          status: true,
          industry: true,
        },
      }),
      this.prisma.post.findMany({
        where: {
          workspaceId: { in: workspaceIds },
          targets: {
            some: { caption: { contains: query, mode: 'insensitive' } },
          },
        },
        take: limit,
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          status: true,
          scheduledAt: true,
          workspace: { select: { id: true, clientName: true } },
          targets: { select: { platform: true }, take: 4 },
        },
      }),
      this.prisma.publishingQueueItem.findMany({
        where: {
          agencyId,
          workspaceId: { in: workspaceIds },
          contentItem: {
            title: { contains: query, mode: 'insensitive' },
          },
        },
        take: limit,
        select: {
          id: true,
          status: true,
          platform: true,
          contentItem: { select: { id: true, title: true } },
          workspace: { select: { clientName: true } },
        },
      }),
    ]);

    return { q: query, content, clients, posts, queue };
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
    // Reuse workspace access semantics via WorkspacesService.list
    const list = await this.workspaces.list(agencyId, userId, role);
    return list.map((w) => w.id);
  }
}
