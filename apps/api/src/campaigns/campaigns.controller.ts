import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CreateCampaignSchema, JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { CampaignsService } from './campaigns.service';

@Controller('campaigns')
@UseGuards(JwtAuthGuard)
export class CampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get('workspace/:workspaceId')
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.campaigns.list(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateCampaignSchema, body);
    return this.campaigns.create(user.agencyId, user.sub, user.role, input);
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.campaigns.get(user.agencyId, user.sub, user.role, id);
  }

  @Post(':id/attach')
  attach(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { postId: string },
  ) {
    return this.campaigns.attachPost(
      user.agencyId,
      user.sub,
      user.role,
      id,
      body.postId,
    );
  }

  @Post(':id/duplicate')
  duplicate(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.campaigns.duplicate(user.agencyId, user.sub, user.role, id);
  }
}
