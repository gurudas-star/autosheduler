import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
  Req as NestReq,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { JwtPayload } from '@agencyflow/shared';
import { MediaService } from './media.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('workspace/:workspaceId/upload-url')
  @UseGuards(JwtAuthGuard)
  uploadUrl(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Body() body: { filename: string; contentType: string },
  ) {
    return this.media.createUploadUrl(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      body.filename,
      body.contentType || 'video/mp4',
    );
  }

  @Get('workspace/:workspaceId')
  @UseGuards(JwtAuthGuard)
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.media.list(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Put('local-upload')
  async localUpload(
    @Query('key') key: string,
    @NestReq() req: Request & { body?: Buffer },
    @Res() res: Response,
  ) {
    const body = req.body;
    const buffer = Buffer.isBuffer(body)
      ? body
      : Buffer.from(typeof body === 'string' ? body : '');
    if (!buffer.length) {
      return res.status(400).json({ message: 'Empty upload body' });
    }
    const result = await this.media.saveLocalUpload(key, buffer);
    return res.json(result);
  }

  @Get('file')
  serveFile(@Query('key') key: string, @Res() res: Response) {
    const { buffer, mimeType } = this.media.readLocalFile(key);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Accept-Ranges', 'bytes');
    return res.send(buffer);
  }
}
