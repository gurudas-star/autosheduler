import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CreateInvoiceSchema, JwtPayload } from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { InvoicesService } from './invoices.service';

@Controller('invoices')
@UseGuards(JwtAuthGuard)
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get('workspace/:workspaceId')
  list(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.invoices.list(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateInvoiceSchema, body);
    return this.invoices.create(user.agencyId, user.sub, user.role, input);
  }

  @Post(':id/paid')
  paid(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.invoices.markPaid(user.agencyId, user.sub, user.role, id);
  }
}
