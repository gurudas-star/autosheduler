import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  BulkCreatePostsSchema,
  CreatePostSchema,
  JwtPayload,
  SchedulePostSchema,
} from '@agencyflow/shared';
import { PostsService } from './posts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';

@Controller('posts')
@UseGuards(JwtAuthGuard)
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get('workspace/:workspaceId')
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.posts.list(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Get('calendar')
  calendar(
    @CurrentUser() user: JwtPayload,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('platform') platform?: string,
    @Query('status') status?: string,
    @Query('workflowStatus') workflowStatus?: string,
  ) {
    if (!from || !to) {
      return [];
    }
    return this.posts.calendar(
      user.agencyId,
      user.sub,
      user.role,
      from,
      to,
      workspaceId,
      { platform, status, workflowStatus },
    );
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.posts.get(user.agencyId, user.sub, user.role, id);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreatePostSchema, body);
    return this.posts.create(user.agencyId, user.sub, user.role, input);
  }

  @Post('bulk')
  bulk(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(BulkCreatePostsSchema, body);
    return this.posts.bulkCreate(user.agencyId, user.sub, user.role, input);
  }

  @Post(':id/schedule')
  schedule(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(SchedulePostSchema, body);
    return this.posts.schedule(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input.scheduledAt,
    );
  }

  @Post(':id/submit-approval')
  submitApproval(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { reviewerEmail?: string },
  ) {
    return this.posts.submitForApproval(
      user.agencyId,
      user.sub,
      user.role,
      id,
      body?.reviewerEmail,
    );
  }
}
