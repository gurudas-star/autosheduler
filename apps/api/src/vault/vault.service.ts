import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { CreateVaultItemInput } from '@agencyflow/shared';
import { decryptSecret, encryptSecret } from '../common/encryption';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

@Injectable()
export class VaultService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
  ) {}

  async list(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const rows = await this.prisma.vaultItem.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      username: r.username,
      url: r.url,
      notes: r.notes,
      createdAt: r.createdAt,
      hasSecret: Boolean(r.secretEnc),
    }));
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateVaultItemInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );
    const item = await this.prisma.vaultItem.create({
      data: {
        workspaceId: input.workspaceId,
        label: input.label,
        username: input.username,
        secretEnc: encryptSecret(input.secret),
        url: input.url,
        notes: input.notes,
      },
    });
    return {
      id: item.id,
      label: item.label,
      username: item.username,
      url: item.url,
      notes: item.notes,
      createdAt: item.createdAt,
    };
  }

  async reveal(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const item = await this.prisma.vaultItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('Vault item not found');
    await this.workspaces.assertAccess(
      agencyId,
      item.workspaceId,
      userId,
      role,
    );
    await this.prisma.auditLog.create({
      data: {
        agencyId,
        actorUserId: userId,
        action: 'vault.revealed',
        entity: 'vault_item',
        entityId: id,
      },
    });
    return {
      id: item.id,
      label: item.label,
      username: item.username,
      secret: decryptSecret(item.secretEnc),
      url: item.url,
      notes: item.notes,
    };
  }
}
