import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyRole, Prisma } from '@prisma/client';
import { CreateInvoiceInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

@Injectable()
export class InvoicesService {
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
    return this.prisma.invoice.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateInvoiceInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );
    const count = await this.prisma.invoice.count({
      where: { workspaceId: input.workspaceId },
    });
    const number =
      input.number?.trim() ||
      `INV-${new Date().getFullYear()}-${String(count + 1).padStart(3, '0')}`;

    return this.prisma.invoice.create({
      data: {
        workspaceId: input.workspaceId,
        number,
        amountCents: input.amountCents,
        currency: input.currency ?? 'USD',
        status: 'sent',
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        notes: input.notes,
        lineItemsJson: (input.lineItems ?? []) as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async markPaid(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    id: string,
  ) {
    const inv = await this.prisma.invoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice not found');
    await this.workspaces.assertAccess(
      agencyId,
      inv.workspaceId,
      userId,
      role,
    );
    return this.prisma.invoice.update({
      where: { id },
      data: { status: 'paid', paidAt: new Date() },
    });
  }
}
