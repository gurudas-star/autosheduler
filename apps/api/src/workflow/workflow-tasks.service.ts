import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyRole, WorkflowTaskStatus } from '@prisma/client';
import { UpdateWorkflowTaskInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AGENCY_WIDE_ROLES } from '../common/roles';
import { WorkflowEngineService } from './workflow-engine.service';

@Injectable()
export class WorkflowTasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: WorkflowEngineService,
  ) {}

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    filters?: {
      status?: WorkflowTaskStatus;
      assignedToMe?: boolean;
      workspaceId?: string;
      overdue?: boolean;
    },
  ) {
    const openStatuses: WorkflowTaskStatus[] = [
      'BACKLOG',
      'IN_PROGRESS',
      'REVIEW',
      'REWORK',
    ];
    return this.prisma.workflowTask.findMany({
      where: {
        agencyId,
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.assignedToMe ? { assignedUserId: userId } : {}),
        ...(filters?.overdue
          ? {
              status: { in: openStatuses },
              dueAt: { lt: new Date() },
            }
          : {}),
        ...(filters?.workspaceId
          ? { instance: { workspaceId: filters.workspaceId } }
          : !AGENCY_WIDE_ROLES.includes(role)
            ? {
                OR: [
                  { assignedUserId: userId },
                  {
                    node: {
                      assignedRole: role,
                    },
                  },
                  ...(role === 'account_manager'
                    ? [
                        {
                          instance: {
                            workspace: { accountManagerUserId: userId },
                          },
                        },
                      ]
                    : []),
                ],
              }
            : {}),
      },
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      include: {
        node: { select: { id: true, key: true, name: true, type: true } },
        assignedUser: { select: { id: true, name: true, email: true } },
        instance: {
          select: {
            id: true,
            status: true,
            workspaceId: true,
            contentItem: {
              select: {
                id: true,
                title: true,
                statusKey: true,
                priority: true,
                workspace: { select: { id: true, clientName: true } },
              },
            },
          },
        },
      },
      take: 200,
    });
  }

  async board(agencyId: string, userId: string, role: AgencyRole) {
    const tasks = await this.list(agencyId, userId, role);
    const columns: Record<string, typeof tasks> = {
      BACKLOG: [],
      IN_PROGRESS: [],
      REVIEW: [],
      REJECTED: [],
      REWORK: [],
      APPROVED: [],
      COMPLETED: [],
    };
    for (const t of tasks) {
      const key = columns[t.status] ? t.status : 'BACKLOG';
      columns[key].push(t);
    }
    return columns;
  }

  async update(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
    input: UpdateWorkflowTaskInput,
  ) {
    const task = await this.prisma.workflowTask.findFirst({
      where: { id, agencyId },
    });
    if (!task) throw new NotFoundException('Task not found');
    return this.prisma.workflowTask.update({
      where: { id },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.assignedUserId !== undefined
          ? { assignedUserId: input.assignedUserId }
          : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.dueAt !== undefined
          ? { dueAt: input.dueAt ? new Date(input.dueAt) : null }
          : {}),
      },
      include: {
        node: true,
        assignedUser: { select: { id: true, name: true, email: true } },
      },
    });
  }

  approve(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    taskId: string,
    comment?: string,
  ) {
    return this.decide(agencyId, userId, role, taskId, 'APPROVE', comment);
  }

  private async decide(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    taskId: string,
    action: string,
    comment?: string,
    reason?: string,
  ) {
    const task = await this.prisma.workflowTask.findFirst({
      where: { id: taskId, agencyId },
    });
    if (!task) throw new NotFoundException('Task not found');
    return this.engine.transition({
      instanceId: task.instanceId,
      action,
      actor: { userId, role },
      comment,
      reason,
      visibility: 'internal',
    });
  }
}
