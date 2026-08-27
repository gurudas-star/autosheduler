import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CreateInboxThreadSchema,
  InboxReplySchema,
  JwtPayload,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { InboxService } from './inbox.service';

@Controller('inbox')
@UseGuards(JwtAuthGuard)
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Get('workspace/:workspaceId')
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.inbox.list(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Post('workspace/:workspaceId/seed')
  seed(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.inbox.seedDemo(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
    );
  }

  @Post('threads')
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateInboxThreadSchema, body);
    return this.inbox.createStub(user.agencyId, user.sub, user.role, input);
  }

  @Get('threads/:id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.inbox.get(user.agencyId, user.sub, user.role, id);
  }

  @Post('threads/:id/reply')
  reply(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(InboxReplySchema, body);
    return this.inbox.reply(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input.body,
      user.email,
    );
  }
}
