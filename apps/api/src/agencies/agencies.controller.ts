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
  InviteMemberSchema,
  JwtPayload,
  UpdateMemberRoleSchema,
} from '@agencyflow/shared';
import { AgenciesService } from './agencies.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';

@Controller('agencies')
export class AgenciesController {
  constructor(private readonly agencies: AgenciesService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload) {
    return this.agencies.get(user.agencyId);
  }

  @Get('action-center')
  @UseGuards(JwtAuthGuard)
  actionCenter(@CurrentUser() user: JwtPayload) {
    return this.agencies.actionCenter(user.agencyId, user.sub, user.role);
  }

  @Get('members')
  @UseGuards(JwtAuthGuard)
  members(@CurrentUser() user: JwtPayload) {
    return this.agencies.listMembers(user.agencyId);
  }

  @Post('members')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('owner', 'admin')
  invite(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(InviteMemberSchema, body);
    return this.agencies.inviteMember(
      user.agencyId,
      user.sub,
      user.role,
      input,
    );
  }

  @Patch('members/:id/role')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('owner', 'admin')
  updateRole(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateMemberRoleSchema, body);
    return this.agencies.updateMemberRole(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input.role,
    );
  }

  @Patch('branding')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('owner', 'admin')
  branding(
    @CurrentUser() user: JwtPayload,
    @Body()
    body: {
      brandingJson: Record<string, unknown>;
      showPoweredBy?: boolean;
      customDomain?: string | null;
    },
  ) {
    return this.agencies.updateBranding(
      user.agencyId,
      body.brandingJson ?? {},
      body.showPoweredBy,
      body.customDomain,
    );
  }

  @Post('custom-domain/verify')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('owner', 'admin')
  verifyDomain(@CurrentUser() user: JwtPayload) {
    return this.agencies.verifyCustomDomain(user.agencyId);
  }

  @Get('by-slug/:slug')
  bySlug(@Param('slug') slug: string) {
    return this.agencies.resolveBySlug(slug);
  }
}
