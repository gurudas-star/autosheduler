import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApprovalDecisionSchema,
  ClientCreateCommentSchema,
  ClientJwtPayload,
  ClientLoginSchema,
  ClientWorkflowDecideSchema,
  CreateClientUserSchema,
  JwtPayload,
} from '@agencyflow/shared';
import { ClientPortalService } from './client-portal.service';
import { ClientJwtAuthGuard } from './client-jwt-auth.guard';
import { CurrentClient } from './current-client.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { parseBody } from '../common/zod';

@Controller()
export class ClientPortalController {
  constructor(private readonly portal: ClientPortalService) {}

  @Post('workspaces/:workspaceId/client-users')
  @UseGuards(JwtAuthGuard)
  createClient(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(CreateClientUserSchema, body);
    return this.portal.createClientUser(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
      input,
    );
  }

  @Get('workspaces/:workspaceId/client-users')
  @UseGuards(JwtAuthGuard)
  listClients(
    @CurrentUser() user: JwtPayload,
    @Param('workspaceId') workspaceId: string,
  ) {
    return this.portal.listClientUsers(
      user.agencyId,
      user.sub,
      user.role,
      workspaceId,
    );
  }

  @Post('client-auth/login')
  clientLogin(@Body() body: unknown) {
    const input = parseBody(ClientLoginSchema, body);
    return this.portal.login(input);
  }

  @Get('client/dashboard')
  @UseGuards(ClientJwtAuthGuard)
  dashboard(@CurrentClient() client: ClientJwtPayload) {
    return this.portal.dashboard(client);
  }

  @Get('client/content')
  @UseGuards(ClientJwtAuthGuard)
  listContent(@CurrentClient() client: ClientJwtPayload) {
    return this.portal.listPendingContent(client);
  }

  @Get('client/content/:id')
  @UseGuards(ClientJwtAuthGuard)
  getContent(
    @CurrentClient() client: ClientJwtPayload,
    @Param('id') id: string,
  ) {
    return this.portal.getContent(client, id);
  }

  @Post('client/content/:id/decide')
  @UseGuards(ClientJwtAuthGuard)
  decideContent(
    @CurrentClient() client: ClientJwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(ClientWorkflowDecideSchema, body);
    return this.portal.decideContent(client, id, input);
  }

  @Get('client/content/:id/history')
  @UseGuards(ClientJwtAuthGuard)
  contentHistory(
    @CurrentClient() client: ClientJwtPayload,
    @Param('id') id: string,
  ) {
    return this.portal.contentHistory(client, id);
  }

  @Get('client/comments')
  @UseGuards(ClientJwtAuthGuard)
  listComments(
    @CurrentClient() client: ClientJwtPayload,
    @Query('entityType') entityType: string,
    @Query('entityId') entityId: string,
  ) {
    return this.portal.listClientComments(client, entityType, entityId);
  }

  @Post('client/comments')
  @UseGuards(ClientJwtAuthGuard)
  createComment(
    @CurrentClient() client: ClientJwtPayload,
    @Body() body: unknown,
  ) {
    const input = parseBody(ClientCreateCommentSchema, body);
    return this.portal.createClientComment(client, input);
  }

  /** Legacy Post-based approvals (kept for back-compat) */
  @Get('client/approvals')
  @UseGuards(ClientJwtAuthGuard)
  listApprovals(@CurrentClient() client: ClientJwtPayload) {
    return this.portal.listApprovals(client);
  }

  @Get('client/approvals/:id')
  @UseGuards(ClientJwtAuthGuard)
  getApproval(
    @CurrentClient() client: ClientJwtPayload,
    @Param('id') id: string,
  ) {
    return this.portal.getApproval(client, id);
  }

  @Post('client/approvals/:id/decide')
  @UseGuards(ClientJwtAuthGuard)
  decide(
    @CurrentClient() client: ClientJwtPayload,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(ApprovalDecisionSchema, body);
    return this.portal.decide(client, id, input);
  }
}
