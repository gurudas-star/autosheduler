import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  AiAssistantRequestSchema,
  AiGenerateRequestSchema,
  AiRepurposeRequestSchema,
  JwtPayload,
  RunAiQaSchema,
  UpdateBrandBrainSchema,
} from '@agencyflow/shared';
import { AiService } from './ai.service';
import { AiQualityService } from './qa/ai-quality.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';

@Controller('ai')
@UseGuards(JwtAuthGuard, ThrottlerGuard)
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly qa: AiQualityService,
  ) {}

  @Get('brain/:workspaceId')
  getBrain(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.ai.getBrain(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Patch('brain/:workspaceId')
  updateBrain(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateBrandBrainSchema, body);
    return this.ai.updateBrain(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      input,
    );
  }

  @Get('insights/:workspaceId')
  insights(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.ai.insights(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Post('captions')
  @Throttle({ default: { limit: 40, ttl: 3_600_000 } })
  generate(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(AiGenerateRequestSchema, body);
    return this.ai.generate(user.agencyId, user.sub, user.role, input);
  }

  @Post('assistant')
  @Throttle({ default: { limit: 40, ttl: 3_600_000 } })
  assistant(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(AiAssistantRequestSchema, body);
    return this.ai.assistant(user.agencyId, user.sub, user.role, input);
  }

  @Post('repurpose')
  @Throttle({ default: { limit: 40, ttl: 3_600_000 } })
  repurpose(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(AiRepurposeRequestSchema, body);
    return this.ai.repurpose(user.agencyId, user.sub, user.role, input);
  }

  @Post('qa/run')
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  runQa(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(RunAiQaSchema, body);
    return this.qa.run(user.agencyId, user.sub, user.role, input);
  }

  @Get('qa')
  listQa(
    @CurrentUser() user: JwtPayload,
    @Query('contentItemId') contentItemId?: string,
  ) {
    if (!contentItemId) return [];
    return this.qa.listForContent(
      user.agencyId,
      user.sub,
      user.role,
      contentItemId,
    );
  }

  @Get('qa/:id')
  getQa(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.qa.get(user.agencyId, user.sub, user.role, id);
  }
}
