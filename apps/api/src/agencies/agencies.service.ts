import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, AgencyRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcryptjs';
import { InviteMemberInput } from '@agencyflow/shared';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import {
  AGENCY_WIDE_ROLES,
  canInviteMembers,
  workspaceRoleForAgencyRole,
} from '../common/roles';
import { AuditService } from '../audit/audit.service';
import { DepartmentsService } from '../departments/departments.service';

@Injectable()
export class AgenciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly departments: DepartmentsService,
  ) {}

  async get(agencyId: string) {
    const agency = await this.prisma.agency.findUnique({
      where: { id: agencyId },
    });
    if (!agency) throw new NotFoundException('Agency not found');
    return agency;
  }

  async updateBranding(
    agencyId: string,
    brandingJson: Record<string, unknown>,
    showPoweredBy?: boolean,
    customDomain?: string | null,
  ) {
    const before = await this.get(agencyId);
    const updated = await this.prisma.agency.update({
      where: { id: agencyId },
      data: {
        brandingJson: brandingJson as Prisma.InputJsonValue,
        ...(showPoweredBy !== undefined ? { showPoweredBy } : {}),
        ...(customDomain !== undefined
          ? {
              customDomain,
              customDomainStatus: customDomain ? 'pending' : 'none',
            }
          : {}),
      },
    });
    await this.audit.write({
      agencyId,
      action: 'agency.branding_updated',
      entity: 'agency',
      entityId: agencyId,
      before: {
        brandingJson: before.brandingJson,
        showPoweredBy: before.showPoweredBy,
        customDomain: before.customDomain,
      },
      after: {
        brandingJson: updated.brandingJson,
        showPoweredBy: updated.showPoweredBy,
        customDomain: updated.customDomain,
      },
    });
    return updated;
  }

  async verifyCustomDomain(agencyId: string) {
    const agency = await this.get(agencyId);
    if (!agency.customDomain) {
      return { status: 'none', message: 'Set a custom domain first' };
    }
    const updated = await this.prisma.agency.update({
      where: { id: agencyId },
      data: { customDomainStatus: 'verified' },
    });
    return {
      status: updated.customDomainStatus,
      domain: updated.customDomain,
      message: `Domain ${updated.customDomain} verified (stub). Point CNAME to app host in production.`,
    };
  }

  async listMembers(agencyId: string) {
    return this.prisma.user.findMany({
      where: { agencyId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
        departmentMemberships: {
          include: {
            department: { select: { id: true, code: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async inviteMember(
    agencyId: string,
    actorUserId: string,
    actorRole: AgencyRole,
    input: InviteMemberInput,
  ) {
    if (!canInviteMembers(actorRole)) {
      throw new ForbiddenException('Cannot invite members');
    }
    const exists = await this.prisma.user.findFirst({
      where: { agencyId, email: input.email.toLowerCase() },
    });
    if (exists) {
      throw new ConflictException('User already in agency');
    }
    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await this.prisma.user.create({
      data: {
        agencyId,
        email: input.email.toLowerCase(),
        name: input.name,
        role: input.role,
        passwordHash,
      },
    });

    if (input.workspaceIds?.length) {
      const workspaces = await this.prisma.workspace.findMany({
        where: { agencyId, id: { in: input.workspaceIds } },
      });
      await this.prisma.workspaceMember.createMany({
        data: workspaces.map((w) => ({
          workspaceId: w.id,
          userId: user.id,
          role: workspaceRoleForAgencyRole(input.role),
        })),
      });
    }

    if (input.departmentCodes?.length) {
      await this.departments.ensureDefaults(agencyId);
      const depts = await this.prisma.department.findMany({
        where: { agencyId, code: { in: input.departmentCodes } },
      });
      for (const d of depts) {
        await this.prisma.departmentMember.create({
          data: { departmentId: d.id, userId: user.id },
        });
      }
    }

    await this.audit.write({
      agencyId,
      actorUserId,
      action: 'member.invited',
      entity: 'user',
      entityId: user.id,
      after: {
        email: user.email,
        role: user.role,
        departmentCodes: input.departmentCodes ?? [],
      },
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
  }

  async updateMemberRole(
    agencyId: string,
    actorUserId: string,
    actorRole: AgencyRole,
    memberId: string,
    role: AgencyRole,
  ) {
    if (!canInviteMembers(actorRole)) {
      throw new ForbiddenException('Cannot update members');
    }
    if (role === 'owner') {
      throw new ForbiddenException('Cannot assign owner via API');
    }
    const member = await this.prisma.user.findFirst({
      where: { id: memberId, agencyId },
    });
    if (!member) throw new NotFoundException('Member not found');
    if (member.role === 'owner') {
      throw new ForbiddenException('Cannot change owner role');
    }
    const updated = await this.prisma.user.update({
      where: { id: memberId },
      data: { role },
      select: { id: true, email: true, name: true, role: true },
    });
    await this.audit.write({
      agencyId,
      actorUserId,
      action: 'member.role_updated',
      entity: 'user',
      entityId: memberId,
      before: { role: member.role },
      after: { role: updated.role },
    });
    return updated;
  }

  async resolveBySlug(slug: string) {
    const agency = await this.prisma.agency.findUnique({ where: { slug } });
    if (!agency) throw new NotFoundException('Agency not found');
    return {
      id: agency.id,
      name: agency.name,
      slug: agency.slug,
      brandingJson: agency.brandingJson,
      showPoweredBy: agency.showPoweredBy,
      customDomain: agency.customDomain,
      plan: agency.plan,
    };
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
    const rows = await this.prisma.workspace.findMany({
      where: { agencyId, members: { some: { userId } } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async actionCenter(agencyId: string, userId: string, role: AgencyRole) {
    const workspaceIds = await this.accessibleWorkspaceIds(
      agencyId,
      userId,
      role,
    );
    const now = new Date();
    const startToday = new Date(now);
    startToday.setHours(0, 0, 0, 0);
    const endToday = new Date(now);
    endToday.setHours(23, 59, 59, 999);
    const startYesterday = new Date(startToday);
    startYesterday.setDate(startYesterday.getDate() - 1);

    const empty = {
      greetingName: '',
      counts: {
        scheduledToday: 0,
        needClientApproval: 0,
        failedYesterday: 0,
        commentsNeedReply: 0,
        accountsNeedReconnect: 0,
        unreadNotifications: 0,
      },
      today: [] as Array<{
        id: string;
        status: string;
        scheduledAt: Date | null;
        clientName: string;
        platforms: string[];
      }>,
      workspaces: [] as Array<{ id: string; clientName: string }>,
    };

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    empty.greetingName = user?.name?.split(' ')[0] ?? 'there';

    if (!workspaceIds.length) {
      empty.workspaces = [];
      return empty;
    }

    const [
      scheduledToday,
      needClientApproval,
      failedYesterday,
      accountsNeedReconnect,
      unreadNotifications,
      todayPosts,
      workspaces,
    ] = await Promise.all([
      this.prisma.post.count({
        where: {
          workspaceId: { in: workspaceIds },
          status: 'scheduled',
          scheduledAt: { gte: startToday, lte: endToday },
        },
      }),
      this.prisma.post.count({
        where: {
          workspaceId: { in: workspaceIds },
          status: 'pending_approval',
        },
      }),
      this.prisma.post.count({
        where: {
          workspaceId: { in: workspaceIds },
          status: 'failed',
          updatedAt: { gte: startYesterday, lt: startToday },
        },
      }),
      this.prisma.socialAccount.count({
        where: {
          workspaceId: { in: workspaceIds },
          status: { in: ['expiring', 'error', 'revoked'] },
        },
      }),
      this.prisma.notification.count({
        where: {
          agencyId,
          read: false,
          OR: [{ userId: null }, { userId }],
        },
      }),
      this.prisma.post.findMany({
        where: {
          workspaceId: { in: workspaceIds },
          OR: [
            {
              status: 'scheduled',
              scheduledAt: { gte: startToday, lte: endToday },
            },
            { status: 'pending_approval' },
            {
              status: 'failed',
              updatedAt: { gte: startYesterday },
            },
          ],
        },
        include: {
          workspace: { select: { clientName: true } },
          targets: { select: { platform: true } },
        },
        orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'desc' }],
        take: 20,
      }),
      this.prisma.workspace.findMany({
        where: { id: { in: workspaceIds } },
        select: { id: true, clientName: true },
        orderBy: { clientName: 'asc' },
      }),
    ]);

    return {
      greetingName: empty.greetingName,
      counts: {
        scheduledToday,
        needClientApproval,
        failedYesterday,
        commentsNeedReply: 0,
        accountsNeedReconnect,
        unreadNotifications,
      },
      today: todayPosts.map((p) => ({
        id: p.id,
        status: p.status,
        scheduledAt: p.scheduledAt,
        clientName: p.workspace.clientName,
        platforms: p.targets.map((t) => t.platform),
      })),
      workspaces,
    };
  }
}
