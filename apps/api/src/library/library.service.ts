import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { CreateFolderInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

@Injectable()
export class LibraryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
  ) {}

  async listFolders(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.contentFolder.findMany({
      where: { workspaceId },
      include: {
        _count: { select: { media: true, children: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createFolder(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateFolderInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );
    if (input.parentId) {
      const parent = await this.prisma.contentFolder.findFirst({
        where: { id: input.parentId, workspaceId: input.workspaceId },
      });
      if (!parent) throw new NotFoundException('Parent folder not found');
    }
    return this.prisma.contentFolder.create({
      data: {
        workspaceId: input.workspaceId,
        name: input.name,
        parentId: input.parentId,
      },
    });
  }

  async searchMedia(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
    q?: string,
    folderId?: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    return this.prisma.mediaAsset.findMany({
      where: {
        workspaceId,
        ...(folderId ? { folderId } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { tags: { contains: q, mode: 'insensitive' } },
                { storageKey: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        folder: { select: { id: true, name: true } },
        _count: { select: { posts: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async moveMedia(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    mediaId: string,
    folderId: string | null,
  ) {
    const media = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaId },
    });
    if (!media) throw new NotFoundException('Media not found');
    await this.workspaces.assertAccess(
      agencyId,
      media.workspaceId,
      userId,
      role,
    );
    if (folderId) {
      const folder = await this.prisma.contentFolder.findFirst({
        where: { id: folderId, workspaceId: media.workspaceId },
      });
      if (!folder) throw new NotFoundException('Folder not found');
    }
    return this.prisma.mediaAsset.update({
      where: { id: mediaId },
      data: { folderId },
    });
  }

  async updateMediaMeta(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    mediaId: string,
    title?: string,
    tags?: string,
  ) {
    const media = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaId },
    });
    if (!media) throw new NotFoundException('Media not found');
    await this.workspaces.assertAccess(
      agencyId,
      media.workspaceId,
      userId,
      role,
    );
    return this.prisma.mediaAsset.update({
      where: { id: mediaId },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(tags !== undefined ? { tags } : {}),
      },
    });
  }
}
