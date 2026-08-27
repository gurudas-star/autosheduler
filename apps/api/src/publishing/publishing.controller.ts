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
  EnqueuePublishingSchema,
  JwtPayload,
  SchedulePublishingSchema,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { PublishingQueueService } from './publishing-queue.service';

@Controller('publishing')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PublishingController {
  constructor(private readonly publishing: PublishingQueueService) {}

  @Get('queue')
  @Roles('owner', 'admin', 'account_manager', 'publisher')
  list(
    @CurrentUser() user: JwtPayload,
    @Query('workspaceId') workspaceId?: string,
    @Query('status') status?: string,
  ) {
    return this.publishing.list(user.agencyId, user.sub, user.role, {
      workspaceId,
      status,
    });
  }

  @Post('queue')
  @Roles('owner', 'admin', 'account_manager', 'publisher')
  enqueue(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(EnqueuePublishingSchema, body);
    return this.publishing.enqueueManual(
      user.agencyId,
      user.sub,
      user.role,
      input,
    );
  }

  @Post('queue/:id/retry')
  @Roles('owner', 'admin', 'publisher')
  retry(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.publishing.retry(user.agencyId, user.sub, user.role, id);
  }

  @Patch('queue/:id/schedule')
  @Roles('owner', 'admin', 'account_manager', 'publisher')
  schedule(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(SchedulePublishingSchema, body);
    return this.publishing.schedule(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input,
    );
  }
}
