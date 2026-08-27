import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { AgencyRole, Prisma } from '@prisma/client';
import {
  CreateClientContactInput,
  UpdateClientContactInput,
  UpdateClientCrmInput,
} from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditService,
  ) {}

  async getProfile(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const ws = await this.prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      include: {
        accountManager: {
          select: { id: true, name: true, email: true, role: true },
        },
        contacts: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
        socialAccounts: {
          select: {
            id: true,
            platform: true,
            displayName: true,
            status: true,
          },
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
        _count: {
          select: {
            posts: true,
            campaigns: true,
            invoices: true,
            vaultItems: true,
            tasks: true,
          },
        },
      },
    });

    const start = new Date();
    start.setDate(1);
    start.setHours(0, 0, 0, 0);

    const publishedThisMonth = await this.prisma.post.count({
      where: {
        workspaceId,
        status: 'published',
        updatedAt: { gte: start },
      },
    });

    const reelsDone = await this.prisma.postPlatformTarget.count({
      where: {
        platform: { in: ['instagram', 'facebook'] },
        publishStatus: 'published',
        publishedAt: { gte: start },
        post: { workspaceId },
      },
    });

    const shortsDone = await this.prisma.postPlatformTarget.count({
      where: {
        platform: 'youtube',
        publishStatus: 'published',
        publishedAt: { gte: start },
        post: { workspaceId },
      },
    });

    return {
      ...ws,
      /** Domain alias — same record as workspace */
      clientId: ws.id,
      progress: {
        publishedThisMonth,
        reels: { done: reelsDone, limit: ws.monthlyReelsLimit },
        posts: { done: publishedThisMonth, limit: ws.monthlyPostsLimit },
        shorts: { done: shortsDone, limit: ws.monthlyShortsLimit },
      },
    };
  }

  async updateProfile(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    input: UpdateClientCrmInput,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const before = await this.prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
    });

    if (input.accountManagerUserId) {
      const am = await this.prisma.user.findFirst({
        where: { id: input.accountManagerUserId, agencyId },
      });
      if (!am) {
        throw new BadRequestException('Account manager user not in organization');
      }
    }

    const data: Prisma.WorkspaceUpdateInput = {};
    if (input.clientName !== undefined) data.clientName = input.clientName;
    if (input.industry !== undefined) data.industry = input.industry;
    if (input.tone !== undefined) data.tone = input.tone;
    if (input.competitors !== undefined) data.competitors = input.competitors;
    if (input.notes !== undefined) data.notes = input.notes;
    if (input.brandVoice !== undefined) data.brandVoice = input.brandVoice;
    if (input.packageName !== undefined) data.packageName = input.packageName;
    if (input.monthlyReelsLimit !== undefined)
      data.monthlyReelsLimit = input.monthlyReelsLimit;
    if (input.monthlyPostsLimit !== undefined)
      data.monthlyPostsLimit = input.monthlyPostsLimit;
    if (input.monthlyShortsLimit !== undefined)
      data.monthlyShortsLimit = input.monthlyShortsLimit;
    if (input.timezone !== undefined) data.timezone = input.timezone;
    if (input.requiresApproval !== undefined)
      data.requiresApproval = input.requiresApproval;
    if (input.brandColorsJson !== undefined) {
      data.brandColorsJson = input.brandColorsJson as Prisma.InputJsonValue;
    }
    if (input.website !== undefined) data.website = input.website;
    if (input.logoUrl !== undefined) data.logoUrl = input.logoUrl;
    if (input.brandGuidelinesUrl !== undefined)
      data.brandGuidelinesUrl = input.brandGuidelinesUrl;
    if (input.workflowDefinitionId !== undefined) {
      data.workflowDefinition = input.workflowDefinitionId
        ? { connect: { id: input.workflowDefinitionId } }
        : { disconnect: true };
    }
    if (input.status !== undefined) data.status = input.status;
    if (input.accountManagerUserId !== undefined) {
      data.accountManager = input.accountManagerUserId
        ? { connect: { id: input.accountManagerUserId } }
        : { disconnect: true };
    }

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data,
      include: {
        accountManager: {
          select: { id: true, name: true, email: true },
        },
        contacts: true,
      },
    });

    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'client.updated',
      entity: 'workspace',
      entityId: workspaceId,
      before: {
        clientName: before.clientName,
        status: before.status,
        accountManagerUserId: before.accountManagerUserId,
        website: before.website,
        workflowDefinitionId: before.workflowDefinitionId,
      },
      after: {
        clientName: updated.clientName,
        status: updated.status,
        accountManagerUserId: updated.accountManagerUserId,
        website: updated.website,
        workflowDefinitionId: updated.workflowDefinitionId,
      },
    });

    return updated;
  }

  async updateApprovalChain(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    steps: string[],
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        approvalChainJson: steps as unknown as Prisma.InputJsonValue,
      },
      select: { id: true, approvalChainJson: true },
    });
  }

  async listContacts(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.clientContact.findMany({
      where: { workspaceId },
      orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
    });
  }

  async createContact(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    input: CreateClientContactInput,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const contact = await this.prisma.clientContact.create({
      data: {
        workspaceId,
        name: input.name,
        email: input.email ?? null,
        phone: input.phone ?? null,
        title: input.title ?? null,
        isPrimary: input.isPrimary ?? false,
      },
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'client.contact_created',
      entity: 'client_contact',
      entityId: contact.id,
      after: contact,
    });
    return contact;
  }

  async updateContact(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    contactId: string,
    input: UpdateClientContactInput,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const existing = await this.prisma.clientContact.findFirst({
      where: { id: contactId, workspaceId },
    });
    if (!existing) throw new NotFoundException('Contact not found');
    const updated = await this.prisma.clientContact.update({
      where: { id: contactId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.isPrimary !== undefined
          ? { isPrimary: input.isPrimary }
          : {}),
      },
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'client.contact_updated',
      entity: 'client_contact',
      entityId: contactId,
      before: existing,
      after: updated,
    });
    return updated;
  }

  async deleteContact(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    contactId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const existing = await this.prisma.clientContact.findFirst({
      where: { id: contactId, workspaceId },
    });
    if (!existing) throw new NotFoundException('Contact not found');
    await this.prisma.clientContact.delete({ where: { id: contactId } });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'client.contact_deleted',
      entity: 'client_contact',
      entityId: contactId,
      before: existing,
    });
    return { ok: true };
  }
}
