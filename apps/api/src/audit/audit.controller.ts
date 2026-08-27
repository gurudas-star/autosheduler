import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuditService } from './audit.service';

@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('owner', 'admin')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query('entity') entity?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.audit.list(user.agencyId, { entity, entityId });
  }
}
