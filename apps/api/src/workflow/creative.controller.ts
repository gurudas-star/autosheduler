import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  CreateCreativeVersionSchema,
  JwtPayload,
  WorkflowTransitionSchema,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { CreativeService } from './creative.service';

@Controller('creative')
@UseGuards(JwtAuthGuard)
export class CreativeController {
  constructor(private readonly creative: CreativeService) {}

  @Get('by-content/:contentItemId')
  listForContent(
    @CurrentUser() user: JwtPayload,
    @Param('contentItemId') contentItemId: string,
  ) {
    return this.creative.listForContent(
      user.agencyId,
      user.sub,
      user.role,
      contentItemId,
    );
  }

  @Post('by-content/:contentItemId')
  ensure(
    @CurrentUser() user: JwtPayload,
    @Param('contentItemId') contentItemId: string,
  ) {
    return this.creative.ensureForContent(
      user.agencyId,
      user.sub,
      user.role,
      contentItemId,
    );
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.creative.get(user.agencyId, user.sub, user.role, id);
  }

  @Post(':id/versions')
  addVersion(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CreateCreativeVersionSchema, body);
    return this.creative.addVersion(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input,
    );
  }

  @Post(':id/submit')
  submit(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = body
      ? parseBody(WorkflowTransitionSchema.partial(), body)
      : {};
    return this.creative.submit(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input.comment,
    );
  }
}
