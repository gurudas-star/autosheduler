import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type AuditWriteInput = {
  agencyId: string;
  actorUserId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
};

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async write(input: AuditWriteInput) {
    return this.prisma.auditLog.create({
      data: {
        agencyId: input.agencyId,
        actorUserId: input.actorUserId ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        metadata: (input.metadata ?? undefined) as
          | Prisma.InputJsonValue
          | undefined,
        beforeJson:
          input.before === undefined
            ? undefined
            : (input.before as Prisma.InputJsonValue),
        afterJson:
          input.after === undefined
            ? undefined
            : (input.after as Prisma.InputJsonValue),
        ip: input.ip ?? null,
      },
    });
  }

  async list(
    agencyId: string,
    opts?: { entity?: string; entityId?: string; take?: number },
  ) {
    return this.prisma.auditLog.findMany({
      where: {
        agencyId,
        ...(opts?.entity ? { entity: opts.entity } : {}),
        ...(opts?.entityId ? { entityId: opts.entityId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: opts?.take ?? 100,
      include: {
        actor: { select: { id: true, name: true, email: true } },
      },
    });
  }
}
