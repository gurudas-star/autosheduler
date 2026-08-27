import { Injectable, NotFoundException } from '@nestjs/common';
import { AgencyRole } from '@prisma/client';
import { CreateInboxThreadInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { randomBytes } from 'crypto';

@Injectable()
export class InboxService {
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
    return this.prisma.inboxThread.findMany({
      where: { workspaceId },
      include: {
        messages: { orderBy: { sentAt: 'desc' }, take: 1 },
        _count: { select: { messages: true } },
      },
      orderBy: { lastMessageAt: 'desc' },
    });
  }

  async get(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    threadId: string,
  ) {
    const thread = await this.prisma.inboxThread.findUnique({
      where: { id: threadId },
      include: {
        messages: { orderBy: { sentAt: 'asc' } },
        workspace: true,
      },
    });
    if (!thread || thread.workspace.agencyId !== agencyId) {
      throw new NotFoundException('Thread not found');
    }
    await this.workspaces.assertAccess(
      agencyId,
      thread.workspaceId,
      userId,
      role,
    );
    return thread;
  }

  async createStub(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateInboxThreadInput,
  ) {
    await this.workspaces.assertAccess(
      agencyId,
      input.workspaceId,
      userId,
      role,
    );
    const externalThreadId = `stub-${randomBytes(6).toString('hex')}`;
    return this.prisma.inboxThread.create({
      data: {
        workspaceId: input.workspaceId,
        platform: input.platform,
        kind: input.kind,
        externalThreadId,
        subject: input.subject || `${input.kind} from ${input.author}`,
        messages: {
          create: {
            direction: 'inbound',
            author: input.author,
            body: input.body,
          },
        },
      },
      include: { messages: true },
    });
  }

  async reply(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    threadId: string,
    body: string,
    authorName: string,
  ) {
    const thread = await this.get(agencyId, userId, role, threadId);
    const msg = await this.prisma.inboxMessage.create({
      data: {
        threadId: thread.id,
        direction: 'outbound',
        author: authorName,
        body,
        externalId: `stub-reply-${randomBytes(4).toString('hex')}`,
      },
    });
    await this.prisma.inboxThread.update({
      where: { id: thread.id },
      data: { lastMessageAt: new Date(), status: 'open' },
    });
    return msg;
  }

  async seedDemo(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    workspaceId: string,
  ) {
    await this.workspaces.assertAccess(agencyId, workspaceId, userId, role);
    const existing = await this.prisma.inboxThread.count({
      where: { workspaceId },
    });
    if (existing > 0) {
      return this.list(agencyId, userId, role, workspaceId);
    }
    await this.createStub(agencyId, userId, role, {
      workspaceId,
      platform: 'instagram',
      kind: 'comment',
      subject: 'Love this Reel!',
      author: '@jamie',
      body: 'Where can I get the template? 🔥',
    });
    await this.createStub(agencyId, userId, role, {
      workspaceId,
      platform: 'facebook',
      kind: 'dm',
      subject: 'Pricing question',
      author: 'Alex M.',
      body: 'Hi! Do you offer monthly packages?',
    });
    return this.list(agencyId, userId, role, workspaceId);
  }
}
