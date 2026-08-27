import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  BindClientWorkflowSchema,
  CloneWorkflowDefinitionSchema,
  CreateWorkflowDefinitionSchema,
  CreateWorkflowEdgeSchema,
  CreateWorkflowNodeSchema,
  JwtPayload,
  UpdateWorkflowDefinitionSchema,
  UpdateWorkflowEdgeSchema,
  UpdateWorkflowNodeSchema,
  WorkflowTransitionSchema,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { WorkflowDefinitionsService } from './workflow-definitions.service';
import { WorkflowEngineService } from './workflow-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AuditService } from '../audit/audit.service';

@Controller('workflows')
@UseGuards(JwtAuthGuard)
export class WorkflowsController {
  constructor(
    private readonly definitions: WorkflowDefinitionsService,
    private readonly engine: WorkflowEngineService,
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.definitions.list(user.agencyId);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateWorkflowDefinitionSchema, body);
    return this.definitions.create(user.agencyId, input);
  }

  @Post('ensure-templates')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  ensure(@CurrentUser() user: JwtPayload) {
    return this.definitions.ensureDemoTemplates(user.agencyId);
  }

  @Get('instances/:id')
  async instance(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const inst = await this.engine.getInstance(id);
    if (inst.agencyId !== user.agencyId) {
      throw new NotFoundException('Workflow instance not found');
    }
    return inst;
  }

  @Get('instances/:id/timeline')
  async timeline(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const inst = await this.engine.getInstance(id);
    if (inst.agencyId !== user.agencyId) {
      throw new NotFoundException('Workflow instance not found');
    }
    return this.engine.getTimeline(id);
  }

  @Post('instances/:id/transition')
  async transition(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const inst = await this.engine.getInstance(id);
    if (inst.agencyId !== user.agencyId) {
      throw new NotFoundException('Workflow instance not found');
    }
    const input = parseBody(WorkflowTransitionSchema, body);
    return this.engine.transition({
      instanceId: id,
      action: input.action,
      actor: { userId: user.sub, role: user.role },
      comment: input.comment,
      reason: input.reason,
      visibility: input.visibility,
    });
  }

  @Patch('clients/:clientId/bind')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin', 'account_manager')
  async bind(
    @CurrentUser() user: JwtPayload,
    @Param('clientId') clientId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(BindClientWorkflowSchema, body);
    await this.workspaces.assertAccess(
      user.agencyId,
      clientId,
      user.sub,
      user.role,
    );
    await this.definitions.get(user.agencyId, input.workflowDefinitionId);
    const updated = await this.prisma.workspace.update({
      where: { id: clientId },
      data: { workflowDefinitionId: input.workflowDefinitionId },
      select: {
        id: true,
        clientName: true,
        workflowDefinitionId: true,
      },
    });
    await this.audit.write({
      agencyId: user.agencyId,
      actorUserId: user.sub,
      action: 'client.workflow_bound',
      entity: 'workspace',
      entityId: clientId,
      after: updated,
    });
    return updated;
  }

  @Post(':id/clone')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  clone(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CloneWorkflowDefinitionSchema, body ?? {});
    return this.definitions.clone(user.agencyId, id, input);
  }

  @Post(':id/nodes')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  addNode(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CreateWorkflowNodeSchema, body);
    return this.definitions.addNode(user.agencyId, id, input);
  }

  @Patch(':id/nodes/:nodeId')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  updateNode(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('nodeId') nodeId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateWorkflowNodeSchema, body);
    return this.definitions.updateNode(user.agencyId, id, nodeId, input);
  }

  @Delete(':id/nodes/:nodeId')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  deleteNode(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('nodeId') nodeId: string,
  ) {
    return this.definitions.deleteNode(user.agencyId, id, nodeId);
  }

  @Post(':id/transitions')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  addTransition(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CreateWorkflowEdgeSchema, body);
    return this.definitions.addTransition(user.agencyId, id, input);
  }

  @Patch(':id/transitions/:transitionId')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  updateTransition(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('transitionId') transitionId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateWorkflowEdgeSchema, body);
    return this.definitions.updateTransition(
      user.agencyId,
      id,
      transitionId,
      input,
    );
  }

  @Delete(':id/transitions/:transitionId')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  deleteTransition(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('transitionId') transitionId: string,
  ) {
    return this.definitions.deleteTransition(user.agencyId, id, transitionId);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateWorkflowDefinitionSchema, body);
    return this.definitions.update(user.agencyId, id, input);
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.definitions.get(user.agencyId, id);
  }
}
