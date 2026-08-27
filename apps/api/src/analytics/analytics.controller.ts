import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { JwtPayload } from '@agencyflow/shared';
import { AnalyticsService } from './analytics.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('workspace/:workspaceId')
  summary(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.analytics.workspaceSummary(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
    );
  }

  @Get('workspace/:workspaceId/advanced')
  advanced(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.analytics.advanced(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
    );
  }
}
