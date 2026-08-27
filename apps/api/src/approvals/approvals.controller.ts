import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApprovalDecisionSchema, JwtPayload } from '@agencyflow/shared';
import { ApprovalsService } from './approvals.service';
import { parseBody } from '../common/zod';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('approvals')
export class ApprovalsController {
  constructor(private readonly approvals: ApprovalsService) {}

  @Get('internal/pending')
  @UseGuards(JwtAuthGuard)
  pendingInternal(@CurrentUser() user: JwtPayload) {
    return this.approvals.listPendingInternal(user.agencyId, user.role);
  }

  @Post('internal/:id/decide')
  @UseGuards(JwtAuthGuard)
  decideInternal(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(ApprovalDecisionSchema, body);
    return this.approvals.decideInternal(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input,
    );
  }

  @Get(':token')
  get(@Param('token') token: string) {
    return this.approvals.getByToken(token);
  }

  @Post(':token/decide')
  decide(@Param('token') token: string, @Body() body: unknown) {
    const input = parseBody(ApprovalDecisionSchema, body);
    return this.approvals.decide(token, input);
  }
}
