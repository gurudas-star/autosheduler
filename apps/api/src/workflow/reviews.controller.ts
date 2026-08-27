import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { JwtPayload, ReviewDecideSchema } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { PrismaService } from '../prisma/prisma.service';
import { WorkflowEngineService } from './workflow-engine.service';
import { NotFoundException } from '@nestjs/common';
import { ContentService } from './content.service';

@Controller('reviews')
@UseGuards(JwtAuthGuard)
export class ReviewsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: WorkflowEngineService,
    private readonly content: ContentService,
  ) {}

  @Post('tasks/:taskId/decide')
  async decideTask(
    @CurrentUser() user: JwtPayload,
    @Param('taskId') taskId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(ReviewDecideSchema, body);
    const task = await this.prisma.workflowTask.findFirst({
      where: { id: taskId, agencyId: user.agencyId },
    });
    if (!task) throw new NotFoundException('Task not found');
    return this.engine.transition({
      instanceId: task.instanceId,
      action: input.decision,
      actor: { userId: user.sub, role: user.role },
      comment: input.comment,
      reason: input.reason,
      visibility: input.visibility,
    });
  }

  @Get('history/:contentId')
  async history(
    @CurrentUser() user: JwtPayload,
    @Param('contentId') contentId: string,
  ) {
    const item = await this.content.get(
      user.agencyId,
      user.sub,
      user.role,
      contentId,
    );
    if (!item.workflowInstance) {
      return {
        contentItemId: contentId,
        decisions: [],
        contentVersions: item.versions,
        creativeVersions: item.creativeTasks.flatMap((t) => t.versions),
      };
    }
    const decisions = await this.engine.getDecisions(item.workflowInstance.id);
    return {
      contentItemId: contentId,
      instanceId: item.workflowInstance.id,
      decisions,
      contentVersions: item.versions,
      creativeVersions: item.creativeTasks.flatMap((t) =>
        t.versions.map((v) => ({
          ...v,
          creativeTaskId: t.id,
        })),
      ),
    };
  }
}
