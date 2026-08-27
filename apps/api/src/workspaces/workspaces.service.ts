import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { CreateWorkspaceInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  AGENCY_WIDE_ROLES,
  CLIENT_MANAGER_ROLES,
} from '../common/roles';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async assertAccess(
    agencyId: string,
    workspaceId: string,
    userId: string,
    role: AgencyRole,
  ) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, agencyId },
    });
    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }
    if (AGENCY_WIDE_ROLES.includes(role)) {
      return workspace;
    }
    if (
      role === 'account_manager' &&
      workspace.accountManagerUserId === userId
    ) {
      return workspace;
    }
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId },
      },
    });
    if (!membership) {
      throw new ForbiddenException('Not a member of this workspace');
    }
    return workspace;
  }

  async list(agencyId: string, userId: string, role: AgencyRole) {
    if (AGENCY_WIDE_ROLES.includes(role)) {
      return this.prisma.workspace.findMany({
        where: { agencyId },
        orderBy: { createdAt: 'asc' },
        include: {
          accountManager: {
            select: { id: true, name: true, email: true },
          },
          contacts: true,
          _count: { select: { socialAccounts: true, posts: true } },
        },
      });
    }
    if (role === 'account_manager') {
      return this.prisma.workspace.findMany({
        where: {
          agencyId,
          OR: [
            { accountManagerUserId: userId },
            { members: { some: { userId } } },
          ],
        },
        orderBy: { createdAt: 'asc' },
        include: {
          accountManager: {
            select: { id: true, name: true, email: true },
          },
          contacts: true,
          _count: { select: { socialAccounts: true, posts: true } },
        },
      });
    }
    return this.prisma.workspace.findMany({
      where: {
        agencyId,
        members: { some: { userId } },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        accountManager: {
          select: { id: true, name: true, email: true },
        },
        contacts: true,
        _count: { select: { socialAccounts: true, posts: true } },
      },
    });
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateWorkspaceInput,
  ) {
    if (!CLIENT_MANAGER_ROLES.includes(role)) {
      throw new ForbiddenException('Cannot create workspace');
    }
    const workspace = await this.prisma.workspace.create({
      data: {
        agencyId,
        clientName: input.clientName,
        timezone: input.timezone,
        requiresApproval: input.requiresApproval,
        accountManagerUserId:
          role === 'account_manager' ? userId : undefined,
        members: {
          create: {
            userId,
            role: 'manager',
          },
        },
      },
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'client.created',
      entity: 'workspace',
      entityId: workspace.id,
      after: {
        clientName: workspace.clientName,
        timezone: workspace.timezone,
      },
    });
    return workspace;
  }

  async get(
    agencyId: string,
    workspaceId: string,
    userId: string,
    role: AgencyRole,
  ) {
    await this.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.workspace.findFirst({
      where: { id: workspaceId, agencyId },
      include: {
        accountManager: {
          select: { id: true, email: true, name: true, role: true },
        },
        contacts: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
        socialAccounts: {
          select: {
            id: true,
            platform: true,
            displayName: true,
            externalAccountId: true,
            status: true,
            tokenExpiresAt: true,
            createdAt: true,
          },
        },
        members: {
          include: {
            user: {
              select: { id: true, email: true, name: true, role: true },
            },
          },
        },
      },
    });
  }

  async updateBrandVoice(
    agencyId: string,
    workspaceId: string,
    userId: string,
    role: AgencyRole,
    brandVoice: string,
  ) {
    await this.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { brandVoice },
    });
  }
}
