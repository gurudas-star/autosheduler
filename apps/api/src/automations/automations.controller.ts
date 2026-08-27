import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CreateAutomationSchema, JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { AutomationsService } from './automations.service';

@Controller('automations')
@UseGuards(JwtAuthGuard)
export class AutomationsController {
  constructor(private readonly automations: AutomationsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.automations.list(user.agencyId);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateAutomationSchema, body);
    return this.automations.create(
      user.agencyId,
      user.sub,
      user.role,
      input,
    );
  }

  @Patch(':id')
  toggle(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { enabled: boolean },
  ) {
    return this.automations.toggle(user.agencyId, id, Boolean(body.enabled));
  }
}
