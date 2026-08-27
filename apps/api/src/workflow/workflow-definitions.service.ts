import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AgencyRole,
  DepartmentCode,
  Prisma,
  WorkflowNodeType,
} from '@prisma/client';
import {
  CloneWorkflowDefinitionInput,
  CreateWorkflowDefinitionInput,
  CreateWorkflowEdgeInput,
  CreateWorkflowNodeInput,
  UpdateWorkflowDefinitionInput,
  UpdateWorkflowEdgeInput,
  UpdateWorkflowNodeInput,
} from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';

type SeedNode = {
  key: string;
  name: string;
  type: WorkflowNodeType;
  assignedRole?: AgencyRole;
  assignedDepartmentCode?: DepartmentCode;
  slaHours?: number;
  allowClientVisibility?: boolean;
  sortOrder: number;
};

type SeedEdge = {
  from: string;
  to: string;
  action: string;
  rework?: boolean;
};

@Injectable()
export class WorkflowDefinitionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(agencyId: string) {
    return this.prisma.workflowDefinition.findMany({
      where: { agencyId },
      orderBy: [{ key: 'asc' }, { version: 'desc' }],
      include: {
        _count: { select: { nodes: true, transitions: true, clients: true } },
      },
    });
  }

  async get(agencyId: string, id: string) {
    const def = await this.prisma.workflowDefinition.findFirst({
      where: { id, agencyId },
      include: {
        nodes: { orderBy: { sortOrder: 'asc' } },
        transitions: true,
        _count: {
          select: {
            instances: true,
            clients: true,
          },
        },
      },
    });
    if (!def) throw new NotFoundException('Workflow definition not found');
    const runningInstances = await this.prisma.workflowInstance.count({
      where: { definitionId: id, agencyId, status: 'RUNNING' },
    });
    return { ...def, runningInstances };
  }

  async create(agencyId: string, input: CreateWorkflowDefinitionInput) {
    try {
      const def = await this.prisma.workflowDefinition.create({
        data: {
          agencyId,
          name: input.name,
          key: input.key,
          version: 1,
          isActive: true,
          nodes: {
            create: [
              {
                key: 'START',
                name: 'Start',
                type: 'START',
                sortOrder: 0,
              },
              {
                key: 'END',
                name: 'End',
                type: 'END',
                sortOrder: 100,
              },
            ],
          },
        },
      });
      return this.get(agencyId, def.id);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Workflow key already exists');
      }
      throw err;
    }
  }

  async update(
    agencyId: string,
    id: string,
    input: UpdateWorkflowDefinitionInput,
  ) {
    await this.requireDefinition(agencyId, id);
    await this.prisma.workflowDefinition.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    return this.get(agencyId, id);
  }

  async clone(
    agencyId: string,
    id: string,
    input: CloneWorkflowDefinitionInput = {},
  ) {
    const source = await this.get(agencyId, id);
    const key =
      input.key ??
      `${source.key}-copy-${Date.now().toString(36).slice(-6)}`;
    const name = input.name ?? `${source.name} (copy)`;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const def = await tx.workflowDefinition.create({
          data: {
            agencyId,
            key,
            name,
            version: 1,
            isActive: true,
          },
        });
        const nodeIds = new Map<string, string>();
        for (const n of source.nodes) {
          const created = await tx.workflowNode.create({
            data: {
              definitionId: def.id,
              key: n.key,
              name: n.name,
              type: n.type,
              assignedRole: n.assignedRole,
              assignedDepartmentCode: n.assignedDepartmentCode,
              slaHours: n.slaHours,
              allowClientVisibility: n.allowClientVisibility,
              sortOrder: n.sortOrder,
              configJson: n.configJson as Prisma.InputJsonValue,
            },
          });
          nodeIds.set(n.id, created.id);
        }
        for (const e of source.transitions) {
          await tx.workflowTransition.create({
            data: {
              definitionId: def.id,
              fromNodeId: nodeIds.get(e.fromNodeId)!,
              toNodeId: nodeIds.get(e.toNodeId)!,
              action: e.action,
              rework: e.rework,
              conditionJson: e.conditionJson as Prisma.InputJsonValue,
              notifyRolesJson: e.notifyRolesJson as Prisma.InputJsonValue,
            },
          });
        }
        return def.id;
      }).then((newId) => this.get(agencyId, newId));
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Workflow key already exists');
      }
      throw err;
    }
  }

  async addNode(
    agencyId: string,
    definitionId: string,
    input: CreateWorkflowNodeInput,
  ) {
    await this.assertEditable(agencyId, definitionId);
    const maxSort = await this.prisma.workflowNode.aggregate({
      where: { definitionId },
      _max: { sortOrder: true },
    });
    const sortOrder =
      input.sortOrder ??
      Math.max(1, (maxSort._max.sortOrder ?? 0) - 1);
    try {
      await this.prisma.workflowNode.create({
        data: {
          definitionId,
          key: input.key,
          name: input.name,
          type: input.type,
          assignedRole: input.assignedRole ?? null,
          assignedDepartmentCode: input.assignedDepartmentCode ?? null,
          slaHours: input.slaHours ?? null,
          allowClientVisibility: input.allowClientVisibility ?? false,
          sortOrder,
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('Node key already exists on this workflow');
      }
      throw err;
    }
    return this.get(agencyId, definitionId);
  }

  async updateNode(
    agencyId: string,
    definitionId: string,
    nodeId: string,
    input: UpdateWorkflowNodeInput,
  ) {
    await this.assertEditable(agencyId, definitionId);
    const node = await this.prisma.workflowNode.findFirst({
      where: { id: nodeId, definitionId },
    });
    if (!node) throw new NotFoundException('Node not found');
    await this.prisma.workflowNode.update({
      where: { id: nodeId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.assignedRole !== undefined
          ? { assignedRole: input.assignedRole }
          : {}),
        ...(input.assignedDepartmentCode !== undefined
          ? { assignedDepartmentCode: input.assignedDepartmentCode }
          : {}),
        ...(input.slaHours !== undefined ? { slaHours: input.slaHours } : {}),
        ...(input.allowClientVisibility !== undefined
          ? { allowClientVisibility: input.allowClientVisibility }
          : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
    return this.get(agencyId, definitionId);
  }

  async deleteNode(agencyId: string, definitionId: string, nodeId: string) {
    await this.assertEditable(agencyId, definitionId);
    const node = await this.prisma.workflowNode.findFirst({
      where: { id: nodeId, definitionId },
    });
    if (!node) throw new NotFoundException('Node not found');
    if (node.type === 'START' || node.type === 'END') {
      throw new BadRequestException('Cannot delete START or END nodes');
    }
    await this.prisma.workflowTransition.deleteMany({
      where: {
        definitionId,
        OR: [{ fromNodeId: nodeId }, { toNodeId: nodeId }],
      },
    });
    await this.prisma.workflowNode.delete({ where: { id: nodeId } });
    return this.get(agencyId, definitionId);
  }

  async addTransition(
    agencyId: string,
    definitionId: string,
    input: CreateWorkflowEdgeInput,
  ) {
    await this.assertEditable(agencyId, definitionId);
    await this.assertNodesBelong(
      definitionId,
      input.fromNodeId,
      input.toNodeId,
    );
    if (input.fromNodeId === input.toNodeId) {
      throw new BadRequestException('Transition cannot point to the same node');
    }
    await this.prisma.workflowTransition.create({
      data: {
        definitionId,
        fromNodeId: input.fromNodeId,
        toNodeId: input.toNodeId,
        action: input.action,
        rework: input.rework ?? false,
      },
    });
    return this.get(agencyId, definitionId);
  }

  async updateTransition(
    agencyId: string,
    definitionId: string,
    transitionId: string,
    input: UpdateWorkflowEdgeInput,
  ) {
    await this.assertEditable(agencyId, definitionId);
    const edge = await this.prisma.workflowTransition.findFirst({
      where: { id: transitionId, definitionId },
    });
    if (!edge) throw new NotFoundException('Transition not found');
    const fromNodeId = input.fromNodeId ?? edge.fromNodeId;
    const toNodeId = input.toNodeId ?? edge.toNodeId;
    await this.assertNodesBelong(definitionId, fromNodeId, toNodeId);
    await this.prisma.workflowTransition.update({
      where: { id: transitionId },
      data: {
        fromNodeId,
        toNodeId,
        ...(input.action !== undefined ? { action: input.action } : {}),
        ...(input.rework !== undefined ? { rework: input.rework } : {}),
      },
    });
    return this.get(agencyId, definitionId);
  }

  async deleteTransition(
    agencyId: string,
    definitionId: string,
    transitionId: string,
  ) {
    await this.assertEditable(agencyId, definitionId);
    const edge = await this.prisma.workflowTransition.findFirst({
      where: { id: transitionId, definitionId },
    });
    if (!edge) throw new NotFoundException('Transition not found');
    await this.prisma.workflowTransition.delete({ where: { id: transitionId } });
    return this.get(agencyId, definitionId);
  }

  private async requireDefinition(agencyId: string, id: string) {
    const def = await this.prisma.workflowDefinition.findFirst({
      where: { id, agencyId },
      select: { id: true },
    });
    if (!def) throw new NotFoundException('Workflow definition not found');
    return def;
  }

  private async assertEditable(agencyId: string, definitionId: string) {
    await this.requireDefinition(agencyId, definitionId);
    const running = await this.prisma.workflowInstance.count({
      where: { definitionId, agencyId, status: 'RUNNING' },
    });
    if (running > 0) {
      throw new BadRequestException(
        'Definition has running instances. Clone it to edit the graph.',
      );
    }
  }

  private async assertNodesBelong(
    definitionId: string,
    fromNodeId: string,
    toNodeId: string,
  ) {
    const wanted = new Set([fromNodeId, toNodeId]);
    const nodes = await this.prisma.workflowNode.findMany({
      where: { definitionId, id: { in: [...wanted] } },
      select: { id: true },
    });
    if (nodes.length !== wanted.size) {
      throw new BadRequestException('Nodes must belong to this workflow');
    }
  }

  async ensureDemoTemplates(agencyId: string) {
    const templateA = await this.upsertTemplate(agencyId, {
      key: 'template-a-standard',
      name: 'Template A — Standard',
      nodes: [
        { key: 'START', name: 'Start', type: 'START', sortOrder: 0 },
        {
          key: 'CONTENT',
          name: 'Content',
          type: 'TASK',
          assignedRole: 'content',
          assignedDepartmentCode: 'CONTENT',
          slaHours: 24,
          sortOrder: 1,
        },
        {
          key: 'CONTENT_REVIEW',
          name: 'Content Review',
          type: 'APPROVAL',
          assignedRole: 'qa',
          assignedDepartmentCode: 'QA',
          slaHours: 4,
          sortOrder: 2,
        },
        {
          key: 'CREATIVE',
          name: 'Creative',
          type: 'TASK',
          assignedRole: 'creative',
          assignedDepartmentCode: 'CREATIVE',
          slaHours: 48,
          sortOrder: 3,
        },
        {
          key: 'CREATIVE_REVIEW',
          name: 'Creative Review',
          type: 'APPROVAL',
          assignedRole: 'qa',
          assignedDepartmentCode: 'QA',
          slaHours: 4,
          sortOrder: 4,
        },
        {
          key: 'ACCOUNT_MANAGER',
          name: 'Account Manager',
          type: 'APPROVAL',
          assignedRole: 'account_manager',
          assignedDepartmentCode: 'ACCOUNTS',
          slaHours: 12,
          sortOrder: 5,
        },
        {
          key: 'CLIENT_APPROVAL',
          name: 'Client Approval',
          type: 'CLIENT_APPROVAL',
          allowClientVisibility: true,
          slaHours: 24,
          sortOrder: 6,
        },
        {
          key: 'FINAL_QA',
          name: 'Final QA',
          type: 'QA',
          assignedRole: 'qa',
          assignedDepartmentCode: 'QA',
          slaHours: 4,
          sortOrder: 7,
        },
        {
          key: 'PUBLISH',
          name: 'Publish',
          type: 'PUBLISH',
          assignedRole: 'publisher',
          assignedDepartmentCode: 'PUBLISHING',
          sortOrder: 8,
        },
        { key: 'END', name: 'End', type: 'END', sortOrder: 9 },
      ],
      edges: [
        { from: 'START', to: 'CONTENT', action: 'START' },
        { from: 'CONTENT', to: 'CONTENT_REVIEW', action: 'SUBMIT' },
        { from: 'CONTENT_REVIEW', to: 'CREATIVE', action: 'APPROVE' },
        { from: 'CONTENT_REVIEW', to: 'CONTENT', action: 'REQUEST_CHANGES', rework: true },
        { from: 'CREATIVE', to: 'CREATIVE_REVIEW', action: 'SUBMIT' },
        { from: 'CREATIVE_REVIEW', to: 'ACCOUNT_MANAGER', action: 'APPROVE' },
        { from: 'CREATIVE_REVIEW', to: 'CREATIVE', action: 'REQUEST_CHANGES', rework: true },
        { from: 'ACCOUNT_MANAGER', to: 'CLIENT_APPROVAL', action: 'SEND_TO_CLIENT' },
        { from: 'ACCOUNT_MANAGER', to: 'CREATIVE', action: 'REQUEST_CHANGES', rework: true },
        { from: 'CLIENT_APPROVAL', to: 'FINAL_QA', action: 'APPROVE' },
        { from: 'CLIENT_APPROVAL', to: 'CREATIVE', action: 'REQUEST_CHANGES', rework: true },
        { from: 'FINAL_QA', to: 'PUBLISH', action: 'COMPLETE_QA' },
        { from: 'FINAL_QA', to: 'CREATIVE', action: 'REQUEST_CHANGES', rework: true },
        { from: 'PUBLISH', to: 'END', action: 'PUBLISH' },
      ],
    });

    const templateC = await this.upsertTemplate(agencyId, {
      key: 'template-c-lightweight',
      name: 'Template C — Lightweight',
      nodes: [
        { key: 'START', name: 'Start', type: 'START', sortOrder: 0 },
        {
          key: 'CONTENT',
          name: 'Content',
          type: 'TASK',
          assignedRole: 'content',
          assignedDepartmentCode: 'CONTENT',
          slaHours: 24,
          sortOrder: 1,
        },
        {
          key: 'CREATIVE',
          name: 'Creative',
          type: 'TASK',
          assignedRole: 'creative',
          assignedDepartmentCode: 'CREATIVE',
          slaHours: 48,
          sortOrder: 2,
        },
        {
          key: 'ACCOUNT_MANAGER',
          name: 'Account Manager',
          type: 'APPROVAL',
          assignedRole: 'account_manager',
          assignedDepartmentCode: 'ACCOUNTS',
          slaHours: 12,
          sortOrder: 3,
        },
        {
          key: 'CLIENT_APPROVAL',
          name: 'Client Approval',
          type: 'CLIENT_APPROVAL',
          allowClientVisibility: true,
          slaHours: 24,
          sortOrder: 4,
        },
        {
          key: 'PUBLISH',
          name: 'Publish',
          type: 'PUBLISH',
          assignedRole: 'publisher',
          assignedDepartmentCode: 'PUBLISHING',
          sortOrder: 5,
        },
        { key: 'END', name: 'End', type: 'END', sortOrder: 6 },
      ],
      edges: [
        { from: 'START', to: 'CONTENT', action: 'START' },
        { from: 'CONTENT', to: 'CREATIVE', action: 'SUBMIT' },
        { from: 'CREATIVE', to: 'ACCOUNT_MANAGER', action: 'SUBMIT' },
        { from: 'ACCOUNT_MANAGER', to: 'CLIENT_APPROVAL', action: 'SEND_TO_CLIENT' },
        { from: 'CLIENT_APPROVAL', to: 'PUBLISH', action: 'APPROVE' },
        { from: 'CLIENT_APPROVAL', to: 'CREATIVE', action: 'REQUEST_CHANGES', rework: true },
        { from: 'PUBLISH', to: 'END', action: 'PUBLISH' },
      ],
    });

    return { templateA, templateC };
  }

  private async upsertTemplate(
    agencyId: string,
    spec: { key: string; name: string; nodes: SeedNode[]; edges: SeedEdge[] },
  ) {
    const existing = await this.prisma.workflowDefinition.findFirst({
      where: { agencyId, key: spec.key, version: 1 },
      include: { nodes: true, transitions: true },
    });
    if (existing && existing.nodes.length > 0) {
      return existing;
    }

    if (existing) {
      await this.prisma.workflowTransition.deleteMany({
        where: { definitionId: existing.id },
      });
      await this.prisma.workflowNode.deleteMany({
        where: { definitionId: existing.id },
      });
      await this.prisma.workflowDefinition.delete({ where: { id: existing.id } });
    }

    return this.prisma.$transaction(async (tx) => {
      const def = await tx.workflowDefinition.create({
        data: {
          agencyId,
          key: spec.key,
          name: spec.name,
          version: 1,
          isActive: true,
        },
      });

      const nodeIds = new Map<string, string>();
      for (const n of spec.nodes) {
        const created = await tx.workflowNode.create({
          data: {
            definitionId: def.id,
            key: n.key,
            name: n.name,
            type: n.type,
            assignedRole: n.assignedRole,
            assignedDepartmentCode: n.assignedDepartmentCode,
            slaHours: n.slaHours,
            allowClientVisibility: n.allowClientVisibility ?? false,
            sortOrder: n.sortOrder,
            configJson: {} as Prisma.InputJsonValue,
          },
        });
        nodeIds.set(n.key, created.id);
      }

      for (const e of spec.edges) {
        await tx.workflowTransition.create({
          data: {
            definitionId: def.id,
            fromNodeId: nodeIds.get(e.from)!,
            toNodeId: nodeIds.get(e.to)!,
            action: e.action,
            rework: e.rework ?? false,
          },
        });
      }

      return tx.workflowDefinition.findUniqueOrThrow({
        where: { id: def.id },
        include: { nodes: true, transitions: true },
      });
    });
  }
}
