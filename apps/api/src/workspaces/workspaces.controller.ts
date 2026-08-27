import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CreateWorkspaceSchema, JwtPayload } from '@agencyflow/shared';
import { WorkspacesService } from './workspaces.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';

@Controller('workspaces')
@UseGuards(JwtAuthGuard)
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.workspaces.list(user.agencyId, user.sub, user.role);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateWorkspaceSchema, body);
    return this.workspaces.create(user.agencyId, user.sub, user.role, input);
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.workspaces.get(user.agencyId, id, user.sub, user.role);
  }

  @Patch(':id/brand-voice')
  brandVoice(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { brandVoice: string },
  ) {
    return this.workspaces.updateBrandVoice(
      user.agencyId,
      id,
      user.sub,
      user.role,
      body.brandVoice,
    );
  }
}
