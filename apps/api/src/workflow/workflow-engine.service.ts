import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AgencyRole,
  ApprovalDecisionKind,
  ContentPriority,
  Prisma,
  WorkflowInstanceStatus,
  WorkflowNodeType,
  WorkflowTaskStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PublishingQueueService } from '../publishing/publishing-queue.service';

export type WorkflowActor = {
  userId?: string;
  clientUserId?: string;
  role: string;
};

export type TransitionInput = {
  instanceId: string;
  action: string;
  actor: WorkflowActor;
  comment?: string;
  visibility?: 'internal' | 'client';
  reason?: string;
  meta?: Record<string, unknown>;
};

const ROLE_ALIASES: Record<string, AgencyRole[]> = {
  content: ['content', 'creator', 'manager', 'admin', 'owner'],
  creative: ['creative', 'creator', 'manager', 'admin', 'owner'],
  qa: ['qa', 'manager', 'admin', 'owner'],
  account_manager: ['account_manager', 'manager', 'admin', 'owner'],
  publisher: ['publisher', 'admin', 'owner'],
  manager: ['manager', 'admin', 'owner', 'account_manager'],
  admin: ['admin', 'owner'],
  owner: ['owner'],
  creator: ['creator', 'content', 'creative', 'manager', 'admin', 'owner'],
};

const DECISION_ACTIONS = new Set([
  'APPROVE',
  'REJECT',
  'REQUEST_CHANGES',
]);

@Injectable()
export class WorkflowEngineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly publishing: PublishingQueueService,
  ) {}

  async start(opts: {
    contentItemId: string;
    definitionId: string;
    actorUserId: string;
    actorRole: AgencyRole;
  }) {
    const content = await this.prisma.contentItem.findUnique({
      where: { id: opts.contentItemId },
      include: { workflowInstance: true },
    });
    if (!content) throw new NotFoundException('Content item not found');
    if (content.workflowInstance) {
      throw new BadRequestException('Workflow already started for content');
    }

    const definition = await this.prisma.workflowDefinition.findFirst({
      where: {
        id: opts.definitionId,
        agencyId: content.agencyId,
        isActive: true,
      },
      include: { nodes: true, transitions: true },
    });
    if (!definition) {
      throw new NotFoundException('Workflow definition not found');
    }

    const startNode = definition.nodes.find((n) => n.type === 'START');
    if (!startNode) {
      throw new BadRequestException('Workflow definition missing START node');
    }

    const startEdge = definition.transitions.find(
      (t) => t.fromNodeId === startNode.id && t.action === 'START',
    );
    const firstTaskNode = startEdge
      ? definition.nodes.find((n) => n.id === startEdge.toNodeId)
      : definition.nodes
          .filter((n) => n.type !== 'START' && n.type !== 'END')
          .sort((a, b) => a.sortOrder - b.sortOrder)[0];

    if (!firstTaskNode) {
      throw new BadRequestException('Workflow has no first task node');
    }

    const instance = await this.prisma.$transaction(async (tx) => {
      const created = await tx.workflowInstance.create({
        data: {
          agencyId: content.agencyId,
          workspaceId: content.workspaceId,
          contentItemId: content.id,
          definitionId: definition.id,
          currentNodeId: firstTaskNode.id,
          status: 'RUNNING',
        },
      });

      await tx.workflowEvent.create({
        data: {
          instanceId: created.id,
          fromNodeId: startNode.id,
          toNodeId: firstTaskNode.id,
          action: 'START',
          actorUserId: opts.actorUserId,
          visibility: 'internal',
        },
      });

      await this.openTaskForNode(tx, {
        agencyId: content.agencyId,
        instanceId: created.id,
        node: firstTaskNode,
        contentTitle: content.title,
        priority: content.priority,
        dueAt: content.dueAt,
        assignedUserId: content.assignedContentUserId,
      });

      await tx.contentItem.update({
        where: { id: content.id },
        data: { statusKey: firstTaskNode.key },
      });

      return created;
    });

    await this.audit.write({
      agencyId: content.agencyId,
      actorUserId: opts.actorUserId,
      action: 'workflow.started',
      entity: 'workflow_instance',
      entityId: instance.id,
      after: {
        contentItemId: content.id,
        definitionId: definition.id,
        currentNodeKey: firstTaskNode.key,
      },
    });

    return this.getInstance(instance.id);
  }

  async transition(input: TransitionInput) {
    let action = input.action.toUpperCase();
    if (['REJECT', 'REQUEST_CHANGES'].includes(action) && !input.reason?.trim()) {
      throw new BadRequestException('Reason required for reject / request changes');
    }

    if (
      ![
        'SUBMIT',
        'APPROVE',
        'SEND_TO_CLIENT',
        'COMPLETE_QA',
        'PUBLISH',
        'REJECT',
        'REQUEST_CHANGES',
      ].includes(action)
    ) {
      throw new BadRequestException(`Unsupported action: ${action}`);
    }

    const instance = await this.prisma.workflowInstance.findUnique({
      where: { id: input.instanceId },
      include: {
        currentNode: true,
        contentItem: {
          include: {
            currentVersion: true,
            creativeTasks: {
              include: { currentVersion: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
        definition: {
          include: {
            transitions: true,
            nodes: true,
          },
        },
      },
    });
    if (!instance) throw new NotFoundException('Workflow instance not found');
    if (instance.status !== 'RUNNING') {
      throw new BadRequestException('Workflow instance is not running');
    }

    this.assertCanAct(instance.currentNode, input.actor);

    let edge = instance.definition.transitions.find(
      (t) => t.fromNodeId === instance.currentNodeId && t.action === action,
    );
    // Template edges use REQUEST_CHANGES; accept REJECT as alias
    if (!edge && action === 'REJECT') {
      edge = instance.definition.transitions.find(
        (t) =>
          t.fromNodeId === instance.currentNodeId &&
          t.action === 'REQUEST_CHANGES',
      );
      if (edge) action = 'REQUEST_CHANGES';
    }
    if (!edge) {
      throw new BadRequestException(
        `Action ${action} is not allowed from node ${instance.currentNode.key}`,
      );
    }

    const toNode = instance.definition.nodes.find((n) => n.id === edge.toNodeId);
    if (!toNode) throw new BadRequestException('Destination node missing');

    if (action === 'SUBMIT') {
      await this.assertReworkVersionGate(instance);
    }

    const contentVersionId = instance.contentItem.currentVersionId;
    const creativeTask = instance.contentItem.creativeTasks[0];
    const creativeVersionId = creativeTask?.currentVersionId ?? null;

    const before = {
      currentNodeKey: instance.currentNode.key,
      statusKey: instance.contentItem.statusKey,
    };

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.workflowTask.updateMany({
        where: {
          instanceId: instance.id,
          nodeId: instance.currentNodeId,
          status: { in: ['BACKLOG', 'IN_PROGRESS', 'REVIEW', 'REWORK'] },
        },
        data: {
          status:
            action === 'REJECT' || action === 'REQUEST_CHANGES'
              ? 'REJECTED'
              : 'COMPLETED',
          completedAt: new Date(),
        },
      });

      if (
        toNode.key === 'CREATIVE' ||
        (toNode.type === 'TASK' && toNode.key.includes('CREATIVE'))
      ) {
        await this.ensureCreativeTask(tx, instance.contentItemId);
      }

      let nextStatus: WorkflowInstanceStatus = 'RUNNING';
      let completedAt: Date | null = null;
      let statusKey = toNode.key;

      if (toNode.type === 'END' || toNode.key === 'END') {
        nextStatus = 'COMPLETED';
        completedAt = new Date();
        statusKey = 'COMPLETED';
      } else if (toNode.type === 'PUBLISH' || toNode.key === 'PUBLISH') {
        statusKey = 'READY_TO_PUBLISH';
      }

      const instanceUpdate: Prisma.WorkflowInstanceUpdateInput = {
        currentNode: { connect: { id: toNode.id } },
        status: nextStatus,
        completedAt,
      };

      // Clear rework gates when successfully leaving a rework node via SUBMIT
      if (action === 'SUBMIT') {
        instanceUpdate.reworkMinContentVersion = null;
        instanceUpdate.reworkMinCreativeVersion = null;
      }

      // Set rework version gates on REQUEST_CHANGES / REJECT
      if (action === 'REQUEST_CHANGES' || action === 'REJECT') {
        const contentVerNum =
          instance.contentItem.currentVersion?.versionNumber ?? 0;
        const creativeVerNum =
          creativeTask?.currentVersion?.versionNumber ?? 0;
        if (toNode.key === 'CONTENT' || toNode.key.includes('CONTENT')) {
          instanceUpdate.reworkMinContentVersion = contentVerNum;
        }
        if (toNode.key === 'CREATIVE' || toNode.key.includes('CREATIVE')) {
          instanceUpdate.reworkMinCreativeVersion = creativeVerNum;
          if (creativeTask?.currentVersionId) {
            await tx.creativeVersion.update({
              where: { id: creativeTask.currentVersionId },
              data: { reviewStatus: 'rejected' },
            });
          }
          if (creativeTask) {
            await tx.creativeTask.update({
              where: { id: creativeTask.id },
              data: { status: 'rejected' },
            });
          }
        }
        statusKey = `REWORK_${toNode.key}`;
      }

      const updated = await tx.workflowInstance.update({
        where: { id: instance.id },
        data: instanceUpdate,
      });

      await tx.contentItem.update({
        where: { id: instance.contentItemId },
        data: { statusKey },
      });

      await tx.workflowEvent.create({
        data: {
          instanceId: instance.id,
          fromNodeId: instance.currentNodeId,
          toNodeId: toNode.id,
          action,
          actorUserId: input.actor.userId,
          comment: input.comment,
          reason: input.reason,
          visibility: input.visibility ?? 'internal',
          metadataJson: (input.meta ?? {}) as Prisma.InputJsonValue,
        },
      });

      let decisionId: string | null = null;
      let reworkTaskId: string | null = null;

      if (DECISION_ACTIONS.has(action)) {
        const kind = action as ApprovalDecisionKind;
        const decision = await tx.approvalDecision.create({
          data: {
            agencyId: instance.agencyId,
            instanceId: instance.id,
            nodeId: instance.currentNodeId,
            decision: kind,
            reason: input.reason,
            comment: input.comment,
            visibility: input.visibility ?? 'internal',
            actorUserId: input.actor.userId,
            actorClientUserId: input.actor.clientUserId,
            contentVersionId,
            creativeVersionId,
          },
        });
        decisionId = decision.id;

        if (action === 'APPROVE' && creativeVersionId) {
          await tx.creativeVersion.update({
            where: { id: creativeVersionId },
            data: { reviewStatus: 'approved' },
          });
        }
      }

      if (nextStatus === 'RUNNING' && toNode.type !== 'SYSTEM') {
        let assignedUserId: string | null =
          toNode.key === 'CONTENT'
            ? instance.contentItem.assignedContentUserId
            : null;
        if (toNode.key === 'CREATIVE' || toNode.key.includes('CREATIVE')) {
          const ct = await tx.creativeTask.findFirst({
            where: { contentItemId: instance.contentItemId },
          });
          assignedUserId = ct?.assignedUserId ?? assignedUserId;
        }

        const reworkTask = await this.openTaskForNode(tx, {
          agencyId: instance.agencyId,
          instanceId: instance.id,
          node: toNode,
          contentTitle: instance.contentItem.title,
          priority: instance.contentItem.priority,
          dueAt: null,
          assignedUserId,
          rework: edge.rework,
          reason: input.reason,
        });
        reworkTaskId = reworkTask.id;

        if (
          decisionId &&
          (action === 'REQUEST_CHANGES' || action === 'REJECT')
        ) {
          await tx.rejectionRecord.create({
            data: {
              decisionId,
              reworkTaskId,
              assignedToUserId: assignedUserId,
              destinationNodeId: toNode.id,
              reworkRequired: true,
            },
          });
        }
      } else if (
        decisionId &&
        (action === 'REQUEST_CHANGES' || action === 'REJECT')
      ) {
        await tx.rejectionRecord.create({
          data: {
            decisionId,
            destinationNodeId: toNode.id,
            reworkRequired: true,
          },
        });
      }

      return updated;
    });

    await this.audit.write({
      agencyId: instance.agencyId,
      actorUserId: input.actor.userId,
      action: 'workflow.transition',
      entity: 'workflow_instance',
      entityId: instance.id,
      before,
      after: {
        action,
        currentNodeKey: toNode.key,
        statusKey:
          action === 'REQUEST_CHANGES' || action === 'REJECT'
            ? `REWORK_${toNode.key}`
            : toNode.type === 'PUBLISH'
              ? 'READY_TO_PUBLISH'
              : toNode.key,
        reason: input.reason,
      },
    });

    const isRework = action === 'REQUEST_CHANGES' || action === 'REJECT';
    const isClientActor = Boolean(input.actor.clientUserId);

    if (isClientActor) {
      const ws = await this.prisma.workspace.findUnique({
        where: { id: instance.workspaceId },
        select: { accountManagerUserId: true },
      });
      await this.notifications.emit({
        agencyId: instance.agencyId,
        templateKey: 'workflow.client_decision',
        userId: ws?.accountManagerUserId ?? null,
        vars: {
          title: instance.contentItem.title,
          decision: action,
          reason: input.reason ?? '',
          toNode: toNode.name,
        },
        entityType: 'content_item',
        entityId: instance.contentItemId,
        fallbackMessage: `Client ${action} on "${instance.contentItem.title}"`,
      });
    } else if (isRework) {
      const ws = await this.prisma.workspace.findUnique({
        where: { id: instance.workspaceId },
        select: { accountManagerUserId: true },
      });
      await this.notifications.emit({
        agencyId: instance.agencyId,
        templateKey: 'workflow.rework',
        userId: ws?.accountManagerUserId ?? null,
        vars: {
          title: instance.contentItem.title,
          reason: input.reason ?? '',
          toNode: toNode.name,
          fromNode: before.currentNodeKey,
          action,
        },
        entityType: 'content_item',
        entityId: instance.contentItemId,
        fallbackMessage: `Rework: ${instance.contentItem.title} — ${input.reason}`,
      });
    } else {
      await this.notifications.emit({
        agencyId: instance.agencyId,
        templateKey: 'workflow.transition',
        userId: null,
        vars: {
          title: instance.contentItem.title,
          fromNode: before.currentNodeKey,
          toNode: toNode.name,
          action,
        },
        entityType: 'content_item',
        entityId: instance.contentItemId,
        fallbackMessage: `${instance.contentItem.title}: ${before.currentNodeKey} → ${toNode.key} (${action})`,
      });
    }

    if (
      !isRework &&
      (toNode.type === 'PUBLISH' || toNode.key === 'PUBLISH')
    ) {
      await this.publishing.enqueueFromWorkflow({
        agencyId: instance.agencyId,
        contentItemId: instance.contentItemId,
        actorUserId: input.actor.userId,
        scheduledAt: instance.contentItem.dueAt ?? null,
      });
    }

    return this.getInstance(result.id);
  }

  async getDecisions(instanceId: string) {
    return this.prisma.approvalDecision.findMany({
      where: { instanceId },
      orderBy: { createdAt: 'asc' },
      include: {
        node: { select: { id: true, key: true, name: true, type: true } },
        actorUser: { select: { id: true, name: true, email: true } },
        rejection: {
          include: {
            destinationNode: {
              select: { id: true, key: true, name: true },
            },
            reworkTask: {
              select: { id: true, title: true, status: true },
            },
          },
        },
      },
    });
  }

  async getInstance(instanceId: string) {
    const instance = await this.prisma.workflowInstance.findUnique({
      where: { id: instanceId },
      include: {
        currentNode: true,
        definition: {
          select: { id: true, name: true, key: true, version: true },
        },
        contentItem: {
          include: {
            currentVersion: true,
            creativeTasks: { include: { currentVersion: true } },
          },
        },
        tasks: {
          orderBy: { createdAt: 'desc' },
          include: {
            node: { select: { id: true, key: true, name: true, type: true } },
            assignedUser: { select: { id: true, name: true, email: true } },
          },
        },
        decisions: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            node: { select: { key: true, name: true } },
            rejection: true,
            actorUser: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!instance) throw new NotFoundException('Workflow instance not found');
    return instance;
  }

  async getTimeline(instanceId: string) {
    const instance = await this.prisma.workflowInstance.findUnique({
      where: { id: instanceId },
      include: {
        currentNode: true,
        definition: { include: { nodes: { orderBy: { sortOrder: 'asc' } } } },
        events: {
          orderBy: { createdAt: 'asc' },
          include: {
            fromNode: { select: { key: true, name: true } },
            toNode: { select: { key: true, name: true } },
            actor: { select: { id: true, name: true } },
          },
        },
        decisions: {
          orderBy: { createdAt: 'asc' },
          include: {
            node: { select: { key: true, name: true } },
            rejection: {
              include: {
                destinationNode: { select: { key: true, name: true } },
              },
            },
            actorUser: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!instance) throw new NotFoundException('Workflow instance not found');

    const eventOrder = instance.events.map((e) => e.toNodeId).filter(Boolean);
    const currentIdx = eventOrder.lastIndexOf(instance.currentNodeId);

    const steps = instance.definition.nodes
      .filter((n) => n.type !== 'START')
      .map((n) => {
        const current = n.id === instance.currentNodeId;
        const idx = eventOrder.indexOf(n.id);
        let state: 'done' | 'current' | 'pending' = 'pending';
        if (current) state = 'current';
        else if (
          instance.status === 'COMPLETED' ||
          (idx >= 0 && (currentIdx < 0 || idx < currentIdx))
        ) {
          state = 'done';
        }
        return {
          key: n.key,
          name: n.name,
          type: n.type,
          state,
        };
      });

    return {
      instanceId,
      status: instance.status,
      currentNodeKey: instance.currentNode.key,
      reworkGates: {
        minContentVersion: instance.reworkMinContentVersion,
        minCreativeVersion: instance.reworkMinCreativeVersion,
      },
      steps,
      events: instance.events,
      decisions: instance.decisions,
    };
  }

  private async assertReworkVersionGate(instance: {
    reworkMinContentVersion: number | null;
    reworkMinCreativeVersion: number | null;
    currentNode: { key: string };
    contentItem: {
      currentVersion: { versionNumber: number } | null;
      creativeTasks: Array<{
        currentVersion: { versionNumber: number } | null;
      }>;
    };
  }) {
    const nodeKey = instance.currentNode.key;
    if (
      instance.reworkMinContentVersion != null &&
      (nodeKey === 'CONTENT' || nodeKey.includes('CONTENT'))
    ) {
      const ver = instance.contentItem.currentVersion?.versionNumber ?? 0;
      if (ver <= instance.reworkMinContentVersion) {
        throw new BadRequestException(
          `New content version required after rework (current v${ver}, need > v${instance.reworkMinContentVersion})`,
        );
      }
    }
    if (
      instance.reworkMinCreativeVersion != null &&
      (nodeKey === 'CREATIVE' || nodeKey.includes('CREATIVE'))
    ) {
      const ver =
        instance.contentItem.creativeTasks[0]?.currentVersion?.versionNumber ??
        0;
      if (ver <= instance.reworkMinCreativeVersion) {
        throw new BadRequestException(
          `New creative version required after rework (current v${ver}, need > v${instance.reworkMinCreativeVersion})`,
        );
      }
    }
  }

  private assertCanAct(
    node: {
      assignedRole: AgencyRole | null;
      type: WorkflowNodeType;
      key: string;
      allowClientVisibility: boolean;
    },
    actor: WorkflowActor,
  ) {
    if (actor.role === 'owner' || actor.role === 'admin') return;

    if (node.type === 'CLIENT_APPROVAL') {
      if (actor.clientUserId || actor.role === 'client') return;
      if (actor.role === 'account_manager' || actor.role === 'manager') return;
      throw new ForbiddenException(
        'Only client (or AM proxy) can act on client approval',
      );
    }

    if (!node.assignedRole) return;
    const allowed = ROLE_ALIASES[node.assignedRole] ?? [node.assignedRole];
    if (!allowed.includes(actor.role as AgencyRole)) {
      throw new ForbiddenException(
        `Role ${actor.role} cannot act on node ${node.key} (needs ${node.assignedRole})`,
      );
    }
  }

  private async openTaskForNode(
    tx: Prisma.TransactionClient,
    opts: {
      agencyId: string;
      instanceId: string;
      node: {
        id: string;
        key: string;
        name: string;
        type: WorkflowNodeType;
        slaHours: number | null;
        assignedDepartmentCode: string | null;
      };
      contentTitle: string;
      priority: ContentPriority;
      dueAt: Date | null;
      assignedUserId?: string | null;
      rework?: boolean;
      reason?: string;
    },
  ) {
    let departmentId: string | null = null;
    if (opts.node.assignedDepartmentCode) {
      const dept = await tx.department.findFirst({
        where: {
          agencyId: opts.agencyId,
          code: opts.node.assignedDepartmentCode as never,
        },
      });
      departmentId = dept?.id ?? null;
    }

    let dueAt = opts.dueAt;
    if (!dueAt && opts.node.slaHours) {
      dueAt = new Date(Date.now() + opts.node.slaHours * 3600_000);
    }

    const status: WorkflowTaskStatus =
      opts.node.type === 'APPROVAL' ||
      opts.node.type === 'CLIENT_APPROVAL' ||
      opts.node.type === 'QA'
        ? 'REVIEW'
        : opts.rework
          ? 'REWORK'
          : 'IN_PROGRESS';

    const description = opts.rework
      ? `Rework required${opts.reason ? `: ${opts.reason}` : ''}`
      : '';

    return tx.workflowTask.create({
      data: {
        agencyId: opts.agencyId,
        instanceId: opts.instanceId,
        nodeId: opts.node.id,
        title: `${opts.rework ? '[Rework] ' : ''}${opts.node.name}: ${opts.contentTitle}`,
        description,
        assignedUserId: opts.assignedUserId ?? null,
        departmentId,
        priority: opts.priority,
        status,
        dueAt,
      },
    });
  }

  private async ensureCreativeTask(
    tx: Prisma.TransactionClient,
    contentItemId: string,
  ) {
    const existing = await tx.creativeTask.findFirst({
      where: { contentItemId },
    });
    if (existing) return existing;
    return tx.creativeTask.create({
      data: { contentItemId, status: 'draft' },
    });
  }
}
