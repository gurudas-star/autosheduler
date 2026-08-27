import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CreateCommentSchema, JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { CommentsService } from './comments.service';

@Controller('comments')
@UseGuards(JwtAuthGuard)
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get()
  list(
    @CurrentUser() user: JwtPayload,
    @Query('entityType') entityType: string,
    @Query('entityId') entityId: string,
    @Query('clientOnly') clientOnly?: string,
  ) {
    return this.comments.list(user.agencyId, user.sub, user.role, {
      entityType,
      entityId,
      clientOnly: clientOnly === 'true',
    });
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateCommentSchema, body);
    return this.comments.create(user.agencyId, user.sub, user.role, input);
  }

  @Delete(':id')
  softDelete(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.comments.softDelete(user.agencyId, user.sub, user.role, id);
  }
}
