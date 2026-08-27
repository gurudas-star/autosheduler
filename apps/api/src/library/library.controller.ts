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
import { CreateFolderSchema, JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { LibraryService } from './library.service';

@Controller('library')
@UseGuards(JwtAuthGuard)
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @Get('workspace/:workspaceId/folders')
  folders(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.library.listFolders(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
    );
  }

  @Post('folders')
  createFolder(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateFolderSchema, body);
    return this.library.createFolder(user.agencyId, user.sub, user.role, input);
  }

  @Get('workspace/:workspaceId/media')
  media(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Query('q') q?: string,
    @Query('folderId') folderId?: string,
  ) {
    return this.library.searchMedia(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      q,
      folderId,
    );
  }

  @Patch('media/:id')
  updateMedia(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: { folderId?: string | null; title?: string; tags?: string },
  ) {
    if (body.folderId !== undefined) {
      return this.library.moveMedia(
        user.agencyId,
        user.sub,
        user.role,
        id,
        body.folderId,
      );
    }
    return this.library.updateMediaMeta(
      user.agencyId,
      user.sub,
      user.role,
      id,
      body.title,
      body.tags,
    );
  }
}
