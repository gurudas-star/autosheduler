import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { FileStorageService } from '../files/file-storage.service';
import { Readable } from 'stream';
import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
    private readonly files: FileStorageService,
  ) {}

  async createUploadUrl(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    filename: string,
    contentType: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const key = this.files.buildKey(agencyId, workspaceId, filename);
    const target = await this.files.createUploadTarget(key, contentType);

    const asset = await this.prisma.mediaAsset.create({
      data: {
        workspaceId,
        storageKey: target.storageKey,
        storageUrl: target.storageUrl,
        type: contentType.startsWith('video') ? 'video' : 'image',
        mimeType: contentType,
        uploadedById: userId,
        thumbnailUrl: null,
      },
    });

    return {
      mediaAssetId: asset.id,
      uploadUrl: target.uploadUrl,
      storageUrl: asset.storageUrl,
      storageKey: key,
      storageBackend: this.files.backend,
    };
  }

  async saveLocalUpload(key: string, body: NodeJS.ReadableStream | Buffer) {
    if (!key || key.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    if (Buffer.isBuffer(body)) {
      const dest = this.files.localPath(key);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, body);
    } else {
      await this.files.writeLocalStream(key, body as Readable);
    }
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { storageKey: key },
    });
    const target = await this.files.createUploadTarget(key, 'application/octet-stream');
    if (asset) {
      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: { storageUrl: target.storageUrl },
      });
    }
    return { ok: true, key, storageUrl: target.storageUrl };
  }

  getLocalFile(key: string) {
    if (!key || key.includes('..')) {
      throw new BadRequestException('Invalid storage key');
    }
    if (!this.files.existsLocal(key)) {
      throw new NotFoundException('File not found');
    }
    return { path: this.files.localPath(key), key };
  }

  readLocalFile(key: string): { buffer: Buffer; mimeType: string } {
    this.getLocalFile(key);
    const buffer = this.files.readLocal(key);
    const ext = key.split('.').pop()?.toLowerCase();
    const mime =
      ext === 'mp4'
        ? 'video/mp4'
        : ext === 'webm'
          ? 'video/webm'
          : ext === 'mov'
            ? 'video/quicktime'
            : 'application/octet-stream';
    return { buffer, mimeType: mime };
  }

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.mediaAsset.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }
}
