import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import {
  CreateContentItemSchema,
  CreateContentVersionSchema,
  JwtPayload,
  UpdateContentItemSchema,
  WorkflowTransitionSchema,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { ContentService } from './content.service';
import { WorkflowEngineService } from './workflow-engine.service';

@Controller('content')
@UseGuards(JwtAuthGuard)
export class ContentController {
  constructor(
    private readonly content: ContentService,
    private readonly engine: WorkflowEngineService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query('workspaceId') workspaceId?: string,
    @Query('statusKey') statusKey?: string,
    @Query('platform') platform?: string,
    @Query('priority') priority?: string,
    @Query('assignedToMe') assignedToMe?: string,
    @Query('q') q?: string,
  ) {
    return this.content.list(user.agencyId, user.sub, user.role, {
      workspaceId,
      statusKey,
      platform,
      priority,
      assignedToMe: assignedToMe === 'true',
      q,
    });
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateContentItemSchema, body);
    return this.content.create(user.agencyId, user.sub, user.role, input);
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.content.get(user.agencyId, user.sub, user.role, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateContentItemSchema, body);
    return this.content.update(user.agencyId, user.sub, user.role, id, input);
  }

  @Post(':id/versions')
  addVersion(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CreateContentVersionSchema, body);
    return this.content.addVersion(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input,
    );
  }

  @Post(':id/submit')
  submit(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { comment?: string } | undefined,
  ) {
    return this.content.submit(
      user.agencyId,
      user.sub,
      user.role,
      id,
      body?.comment,
    );
  }

  @Get(':id/timeline')
  timeline(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.content.timeline(user.agencyId, user.sub, user.role, id);
  }

  @Post(':id/transition')
  async transition(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(WorkflowTransitionSchema, body);
    const item = await this.content.get(
      user.agencyId,
      user.sub,
      user.role,
      id,
    );
    if (!item.workflowInstance) {
      throw new BadRequestException('Workflow not started');
    }
    return this.engine.transition({
      instanceId: item.workflowInstance.id,
      action: input.action,
      actor: { userId: user.sub, role: user.role },
      comment: input.comment,
      reason: input.reason,
      visibility: input.visibility,
    });
  }
}
