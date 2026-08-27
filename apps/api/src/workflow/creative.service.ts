import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { CreateCreativeVersionInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { WorkflowEngineService } from './workflow-engine.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class CreativeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly engine: WorkflowEngineService,
    private readonly audit: AuditService,
  ) {}

  async listForContent(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    contentItemId: string,
  ) {
    const content = await this.prisma.contentItem.findFirst({
      where: { id: contentItemId, agencyId },
    });
    if (!content) throw new NotFoundException('Content not found');
    await this.workspaces.assertAccess(
      agencyId,
      content.workspaceId,
      userId,
      role,
    );
    return this.prisma.creativeTask.findMany({
      where: { contentItemId },
      include: {
        versions: { orderBy: { versionNumber: 'desc' } },
        currentVersion: true,
        assignedUser: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async get(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const task = await this.prisma.creativeTask.findUnique({
      where: { id },
      include: {
        contentItem: true,
        versions: { orderBy: { versionNumber: 'desc' } },
        currentVersion: true,
        assignedUser: { select: { id: true, name: true, email: true } },
      },
    });
    if (!task || task.contentItem.agencyId !== agencyId) {
      throw new NotFoundException('Creative task not found');
    }
    await this.workspaces.assertAccess(
      agencyId,
      task.contentItem.workspaceId,
      userId,
      role,
    );
    return task;
  }

  async ensureForContent(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    contentItemId: string,
  ) {
    const content = await this.prisma.contentItem.findFirst({
      where: { id: contentItemId, agencyId },
    });
    if (!content) throw new NotFoundException('Content not found');
    await this.workspaces.assertAccess(
      agencyId,
      content.workspaceId,
      userId,
      role,
    );
    const existing = await this.prisma.creativeTask.findFirst({
      where: { contentItemId },
    });
    if (existing) return this.get(agencyId, userId, role, existing.id);
    const created = await this.prisma.creativeTask.create({
      data: {
        contentItemId,
        assignedUserId: role === 'creative' ? userId : null,
        status: 'draft',
      },
    });
    return this.get(agencyId, userId, role, created.id);
  }

  async addVersion(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    creativeTaskId: string,
    input: CreateCreativeVersionInput,
  ) {
    await this.get(agencyId, userId, role, creativeTaskId);
    const last = await this.prisma.creativeVersion.findFirst({
      where: { creativeTaskId },
      orderBy: { versionNumber: 'desc' },
    });
    const versionNumber = (last?.versionNumber ?? 0) + 1;
    const version = await this.prisma.$transaction(async (tx) => {
      const created = await tx.creativeVersion.create({
        data: {
          creativeTaskId,
          versionNumber,
          mediaAssetId: input.mediaAssetId ?? null,
          fileName: input.fileName ?? null,
          mimeType: input.mimeType ?? null,
          storageUrl: input.storageUrl ?? null,
          comment: input.comment ?? null,
          reviewStatus: 'draft',
          uploadedById: userId,
        },
      });
      await tx.creativeTask.update({
        where: { id: creativeTaskId },
        data: {
          currentVersionId: created.id,
          status: 'draft',
          assignedUserId: userId,
        },
      });
      return created;
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'creative.version_created',
      entity: 'creative_version',
      entityId: version.id,
      after: { creativeTaskId, versionNumber },
    });
    return version;
  }

  async submit(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    creativeTaskId: string,
    comment?: string,
  ) {
    const task = await this.get(agencyId, userId, role, creativeTaskId);
    if (!task.currentVersionId) {
      throw new BadRequestException('Upload a creative version before submit');
    }
    await this.prisma.creativeTask.update({
      where: { id: creativeTaskId },
      data: { status: 'submitted' },
    });
    await this.prisma.creativeVersion.update({
      where: { id: task.currentVersionId },
      data: { reviewStatus: 'submitted' },
    });

    const instance = await this.prisma.workflowInstance.findUnique({
      where: { contentItemId: task.contentItemId },
      include: { currentNode: true },
    });
    if (!instance) {
      throw new BadRequestException('Workflow not started for content');
    }
    return this.engine.transition({
      instanceId: instance.id,
      action: 'SUBMIT',
      actor: { userId, role },
      comment,
      visibility: 'internal',
    });
  }
}
