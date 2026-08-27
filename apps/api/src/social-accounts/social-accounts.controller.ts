import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { JwtPayload } from '@agencyflow/shared';
import { Platform } from '@prisma/client';
import { SocialAccountsService } from './social-accounts.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('social-accounts')
export class SocialAccountsController {
  constructor(private readonly social: SocialAccountsService) {}

  @Get('app-credentials')
  @UseGuards(JwtAuthGuard)
  getCredentials(@CurrentUser() user: JwtPayload) {
    return this.social.getAppCredentials(user.agencyId, user.role);
  }

  @Post('app-credentials')
  @UseGuards(JwtAuthGuard)
  saveCredentials(
    @CurrentUser() user: JwtPayload,
    @Body() dto: {
      metaAppId?: string;
      metaAppSecret?: string;
      googleClientId?: string;
      googleClientSecret?: string;
    },
  ) {
    return this.social.saveAppCredentials(user.agencyId, user.role, dto);
  }

  @Get('workspace/:workspaceId')
  @UseGuards(JwtAuthGuard)
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.social.list(workspaceId, user.agencyId, user.sub, user.role);
  }

  @Post('workspace/:workspaceId/connect/:provider')
  @UseGuards(JwtAuthGuard)
  start(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Param('provider') provider: 'meta' | 'youtube',
  ) {
    return this.social.startOAuth(
      workspaceId,
      user.agencyId,
      user.sub,
      user.role,
      provider,
    );
  }

  @Post('workspace/:workspaceId/stub/:platform')
  @UseGuards(JwtAuthGuard)
  stub(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Param('platform') platform: Platform,
  ) {
    return this.social.connectStub(
      workspaceId,
      user.agencyId,
      user.sub,
      user.role,
      platform,
    );
  }

  @Get('oauth/meta/callback')
  async metaCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ) {
    const result = await this.social.metaCallback(code, state);
    const web = process.env.WEB_URL ?? 'http://localhost:3000';
    return res.redirect(
      `${web}/workspaces/${result.workspaceId}/accounts?connected=meta`,
    );
  }

  @Get('oauth/youtube/callback')
  async youtubeCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ) {
    const result = await this.social.youtubeCallback(code, state);
    const web = process.env.WEB_URL ?? 'http://localhost:3000';
    return res.redirect(
      `${web}/workspaces/${result.workspaceId}/accounts?connected=youtube`,
    );
  }

  @Post(':id/disconnect')
  @UseGuards(JwtAuthGuard)
  disconnect(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.social.disconnect(user.agencyId, user.sub, user.role, id);
  }
}
