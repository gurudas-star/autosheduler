import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CreateVaultItemSchema, JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { VaultService } from './vault.service';

@Controller('vault')
@UseGuards(JwtAuthGuard)
export class VaultController {
  constructor(private readonly vault: VaultService) {}

  @Get('workspace/:workspaceId')
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.vault.list(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateVaultItemSchema, body);
    return this.vault.create(user.agencyId, user.sub, user.role, input);
  }

  @Get(':id/reveal')
  reveal(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.vault.reveal(user.agencyId, user.sub, user.role, id);
  }
}
