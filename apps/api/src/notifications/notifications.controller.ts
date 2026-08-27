import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  JwtPayload,
  UpsertNotificationTemplateSchema,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.notifications.list(user.agencyId, user.sub);
  }

  @Patch('read-all')
  markAll(@CurrentUser() user: JwtPayload) {
    return this.notifications.markAllRead(user.agencyId, user.sub);
  }

  @Get('templates')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  listTemplates(@CurrentUser() user: JwtPayload) {
    return this.notifications.listTemplates(user.agencyId);
  }

  @Post('templates')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  upsertTemplate(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(UpsertNotificationTemplateSchema, body);
    return this.notifications.upsertTemplate(user.agencyId, input);
  }

  @Post('templates/ensure-defaults')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  ensure(@CurrentUser() user: JwtPayload) {
    return this.notifications.ensureDefaultTemplates(user.agencyId);
  }

  @Patch(':id/read')
  markOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.notifications.markRead(user.agencyId, user.sub, id);
  }
}
