import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { SearchService } from './search.service';

@Controller('search')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  run(
    @CurrentUser() user: JwtPayload,
    @Query('q') q = '',
    @Query('limit') limit?: string,
  ) {
    return this.search.search(user.agencyId, user.sub, user.role, q, {
      limit: limit ? Number(limit) : undefined,
    });
  }
}
