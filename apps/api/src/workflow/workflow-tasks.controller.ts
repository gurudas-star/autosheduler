import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  JwtPayload,
  UpdateWorkflowTaskSchema,
  WorkflowTransitionSchema,
} from '@agencyflow/shared';
import { WorkflowTaskStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { WorkflowTasksService } from './workflow-tasks.service';
import { WorkflowEngineService } from './workflow-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { NotFoundException } from '@nestjs/common';

@Controller('workflow-tasks')
@UseGuards(JwtAuthGuard)
export class WorkflowTasksController {
  constructor(
    private readonly tasks: WorkflowTasksService,
    private readonly engine: WorkflowEngineService,
    private readonly prisma: PrismaService,
    private readonly queues: QueueService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query('status') status?: WorkflowTaskStatus,
    @Query('assignedToMe') assignedToMe?: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('overdue') overdue?: string,
  ) {
    return this.tasks.list(user.agencyId, user.sub, user.role, {
      status,
      assignedToMe: assignedToMe === 'true',
      workspaceId,
      overdue: overdue === 'true',
    });
  }

  @Get('board')
  board(@CurrentUser() user: JwtPayload) {
    return this.tasks.board(user.agencyId, user.sub, user.role);
  }

  /** Enqueue an immediate SLA scan for this agency (owner/admin). */
  @Post('sla/run')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  async runSla(@CurrentUser() user: JwtPayload) {
    await this.queues.enqueueSlaScan({
      agencyId: user.agencyId,
      triggeredBy: 'manual',
    });
    return { queued: true, agencyId: user.agencyId };
  }

  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateWorkflowTaskSchema, body);
    return this.tasks.update(user.agencyId, user.sub, user.role, id, input);
  }

  @Post(':id/decide')
  async decide(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(WorkflowTransitionSchema, body);
    const task = await this.prisma.workflowTask.findFirst({
      where: { id, agencyId: user.agencyId },
    });
    if (!task) throw new NotFoundException('Task not found');
    return this.engine.transition({
      instanceId: task.instanceId,
      action: input.action,
      actor: { userId: user.sub, role: user.role },
      comment: input.comment,
      reason: input.reason,
      visibility: input.visibility,
    });
  }
}
