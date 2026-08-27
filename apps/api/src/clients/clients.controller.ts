import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CreateClientContactSchema,
  CreateWorkspaceSchema,
  JwtPayload,
  UpdateApprovalChainSchema,
  UpdateClientContactSchema,
  UpdateClientCrmSchema,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CrmService } from '../crm/crm.service';

/**
 * Domain alias for Workspace (= Client). Prefer /clients in new callers;
 * /workspaces remains for back-compat.
 */
@Controller('clients')
@UseGuards(JwtAuthGuard)
export class ClientsController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly crm: CrmService,
  ) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.workspaces.list(user.agencyId, user.sub, user.role);
  }

  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(CreateWorkspaceSchema, body);
    return this.workspaces.create(
      user.agencyId,
      user.sub,
      user.role,
      input,
    );
  }

  @Get(':id')
  get(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.crm.getProfile(user.agencyId, user.sub, user.role, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateClientCrmSchema, body);
    return this.crm.updateProfile(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input,
    );
  }

  @Patch(':id/approval-chain')
  chain(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateApprovalChainSchema, body);
    return this.crm.updateApprovalChain(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input.steps,
    );
  }

  @Get(':id/contacts')
  listContacts(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.crm.listContacts(user.agencyId, user.sub, user.role, id);
  }

  @Post(':id/contacts')
  createContact(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CreateClientContactSchema, body);
    return this.crm.createContact(
      user.agencyId,
      user.sub,
      user.role,
      id,
      input,
    );
  }

  @Patch(':id/contacts/:contactId')
  updateContact(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('contactId') contactId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateClientContactSchema, body);
    return this.crm.updateContact(
      user.agencyId,
      user.sub,
      user.role,
      id,
      contactId,
      input,
    );
  }

  @Delete(':id/contacts/:contactId')
  deleteContact(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Param('contactId') contactId: string,
  ) {
    return this.crm.deleteContact(
      user.agencyId,
      user.sub,
      user.role,
      id,
      contactId,
    );
  }
}
