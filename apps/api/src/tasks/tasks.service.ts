import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { CreateTaskInput, UpdateTaskInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

@Injectable()
export class TasksService {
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
    return this.prisma.clientTask.findMany({
      where: { workspaceId },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateTaskInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );
    return this.prisma.clientTask.create({
      data: {
        workspaceId: input.workspaceId,
        title: input.title,
        body: input.body ?? '',
        postId: input.postId,
        assigneeUserId: input.assigneeUserId,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        createdById: userId,
      },
    });
  }

  async update(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
    input: UpdateTaskInput,
  ) {
    const task = await this.prisma.clientTask.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Task not found');
    await this.workspaces.assertAccess(
      agencyId,
      task.workspaceId,
      userId,
      role,
    );
    return this.prisma.clientTask.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.assigneeUserId !== undefined
          ? { assigneeUserId: input.assigneeUserId }
          : {}),
        ...(input.dueAt !== undefined
          ? { dueAt: input.dueAt ? new Date(input.dueAt) : null }
          : {}),
      },
    });
  }
}
