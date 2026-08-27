import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { CreateCampaignInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
  ) {}

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.campaign.findMany({
      where: { workspaceId },
      include: {
        _count: { select: { posts: true } },
        posts: {
          select: {
            id: true,
            status: true,
            scheduledAt: true,
            targets: { select: { platform: true } },
          },
          orderBy: { scheduledAt: 'asc' },
          take: 50,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateCampaignInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );
    return this.prisma.campaign.create({
      data: {
        workspaceId: input.workspaceId,
        name: input.name,
        description: input.description,
        startDate: input.startDate ? new Date(input.startDate) : null,
        endDate: input.endDate ? new Date(input.endDate) : null,
      },
    });
  }

  async get(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id },
      include: {
        workspace: true,
        posts: {
          include: {
            targets: true,
            mediaAsset: true,
          },
          orderBy: { scheduledAt: 'asc' },
        },
      },
    });
    if (!campaign || campaign.workspace.agencyId !== agencyId) {
      throw new NotFoundException('Campaign not found');
    }
    await this.workspaces.assertAccess(
      agencyId,
      campaign.workspaceId,
      userId,
      role,
    );
    return campaign;
  }

  async attachPost(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    campaignId: string,
    postId: string,
  ) {
    const campaign = await this.get(agencyId, userId, role, campaignId);
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.workspaceId !== campaign.workspaceId) {
      throw new BadRequestException('Post must belong to the same client');
    }
    return this.prisma.post.update({
      where: { id: postId },
      data: { campaignId },
    });
  }

  async duplicate(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    campaignId: string,
  ) {
    const campaign = await this.get(agencyId, userId, role, campaignId);
    const copy = await this.prisma.campaign.create({
      data: {
        workspaceId: campaign.workspaceId,
        name: `${campaign.name} (copy)`,
        description: campaign.description,
        status: 'active',
        startDate: campaign.startDate
          ? new Date(
              campaign.startDate.getTime() + 365 * 24 * 60 * 60 * 1000,
            )
          : null,
        endDate: campaign.endDate
          ? new Date(campaign.endDate.getTime() + 365 * 24 * 60 * 60 * 1000)
          : null,
      },
    });
    return copy;
  }
}
