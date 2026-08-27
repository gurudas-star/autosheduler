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
  JwtPayload,
  UpdateApprovalChainSchema,
  UpdateClientContactSchema,
  UpdateClientCrmSchema,
} from '@agencyflow/shared';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';
import { CrmService } from './crm.service';

@Controller('crm')
@UseGuards(JwtAuthGuard)
export class CrmController {
  constructor(private readonly crm: CrmService) {}

  @Get(':workspaceId')
  get(@CurrentUser() user: JwtPayload, @Param('workspaceId') workspaceId: string) {
    return this.crm.getProfile(user.agencyId, user.sub, user.role, workspaceId);
  }

  @Patch(':workspaceId')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateClientCrmSchema, body);
    return this.crm.updateProfile(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      input,
    );
  }

  @Patch(':workspaceId/approval-chain')
  chain(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateApprovalChainSchema, body);
    return this.crm.updateApprovalChain(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      input.steps,
    );
  }

  @Get(':workspaceId/contacts')
  listContacts(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.crm.listContacts(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
    );
  }

  @Post(':workspaceId/contacts')
  createContact(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CreateClientContactSchema, body);
    return this.crm.createContact(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      input,
    );
  }

  @Patch(':workspaceId/contacts/:contactId')
  updateContact(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Param('contactId') contactId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(UpdateClientContactSchema, body);
    return this.crm.updateContact(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      contactId,
      input,
    );
  }

  @Delete(':workspaceId/contacts/:contactId')
  deleteContact(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Param('contactId') contactId: string,
  ) {
    return this.crm.deleteContact(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      contactId,
    );
  }
}
