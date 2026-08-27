import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { DashboardsService } from './dashboards.service';

@Controller('dashboards')
@UseGuards(JwtAuthGuard)
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  /** Role-aware home dashboard for the current staff user */
  @Get('me')
  me(@CurrentUser() user: JwtPayload) {
    return this.dashboards.me(user.agencyId, user.sub, user.role);
  }
}
