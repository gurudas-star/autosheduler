import {
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { ReportsService } from './reports.service';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('productivity')
  @Roles('owner', 'admin', 'account_manager')
  productivity(
    @CurrentUser() user: JwtPayload,
    @Query('days') days?: string,
  ) {
    return this.reports.productivity(
      user.agencyId,
      user.sub,
      user.role,
      days ? Number(days) : 30,
    );
  }

  @Get('approvals')
  @Roles('owner', 'admin', 'account_manager')
  approvals(@CurrentUser() user: JwtPayload, @Query('days') days?: string) {
    return this.reports.approvals(
      user.agencyId,
      user.sub,
      user.role,
      days ? Number(days) : 30,
    );
  }

  @Get('publishing')
  @Roles('owner', 'admin', 'account_manager')
  publishing(@CurrentUser() user: JwtPayload, @Query('days') days?: string) {
    return this.reports.publishing(
      user.agencyId,
      user.sub,
      user.role,
      days ? Number(days) : 30,
    );
  }

  @Get('team')
  @Roles('owner', 'admin', 'account_manager')
  team(@CurrentUser() user: JwtPayload, @Query('days') days?: string) {
    return this.reports.team(
      user.agencyId,
      user.sub,
      user.role,
      days ? Number(days) : 30,
    );
  }

  @Get('workspace/:workspaceId')
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.reports.list(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Post('workspace/:workspaceId/monthly')
  generate(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.reports.generateMonthly(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
    );
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.reports.get(user.agencyId, user.sub, user.role, id);
  }
}
