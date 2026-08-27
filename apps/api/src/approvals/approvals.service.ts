import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AgencyRole, Prisma } from '@prisma/client';
import { ApprovalDecisionInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { AutomationsService } from '../automations/automations.service';

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queues: QueueService,
    @Optional() private readonly automations?: AutomationsService,
  ) {}

  parseChain(raw: unknown): string[] {
    if (Array.isArray(raw) && raw.length) {
      return raw.map(String);
    }
    return ['client'];
  }

  async getByToken(token: string) {
    const approval = await this.prisma.approvalRequest.findUnique({
      where: { token },
      include: {
        comments: { orderBy: { createdAt: 'asc' } },
        post: {
          include: {
            mediaAsset: true,
            targets: true,
            workspace: {
              include: {
                agency: {
                  select: {
                    name: true,
                    slug: true,
                    brandingJson: true,
                    showPoweredBy: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!approval) {
      throw new NotFoundException('Approval request not found');
    }
    if (approval.expiresAt < new Date()) {
      if (approval.status === 'pending') {
        await this.prisma.approvalRequest.update({
          where: { id: approval.id },
          data: { status: 'expired' },
        });
      }
      throw new GoneException('Approval link has expired');
    }
    return approval;
  }

  async decide(token: string, input: ApprovalDecisionInput) {
    const approval = await this.getByToken(token);
    if (approval.status !== 'pending') {
      throw new BadRequestException('Approval already decided');
    }
    if (approval.stepRole !== 'client') {
      throw new BadRequestException(
        'This step requires an internal team approval, not the client link',
      );
    }
    return this.applyDecision(approval, input);
  }

  async decideById(
    approvalId: string,
    workspaceId: string,
    input: ApprovalDecisionInput,
  ) {
    const approval = await this.prisma.approvalRequest.findFirst({
      where: {
        id: approvalId,
        post: { workspaceId },
      },
      include: {
        post: { include: { workspace: true } },
      },
    });
    if (!approval) {
      throw new NotFoundException('Approval request not found');
    }
    if (approval.expiresAt < new Date()) {
      if (approval.status === 'pending') {
        await this.prisma.approvalRequest.update({
          where: { id: approval.id },
          data: { status: 'expired' },
        });
      }
      throw new GoneException('Approval request has expired');
    }
    if (approval.status !== 'pending') {
      throw new BadRequestException('Approval already decided');
    }
    if (approval.stepRole !== 'client') {
      throw new BadRequestException(
        'Waiting on an internal team step before client review',
      );
    }
    return this.applyDecision(approval, input);
  }

  async decideInternal(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    approvalId: string,
    input: ApprovalDecisionInput,
  ) {
    const approval = await this.prisma.approvalRequest.findFirst({
      where: { id: approvalId, post: { workspace: { agencyId } } },
      include: { post: { include: { workspace: true } } },
    });
    if (!approval) throw new NotFoundException('Approval request not found');
    if (approval.status !== 'pending') {
      throw new BadRequestException('Approval already decided');
    }
    if (approval.stepRole === 'client') {
      throw new BadRequestException('Use the client portal for this step');
    }
    const step = approval.stepRole;
    const allowed =
      role === 'owner' ||
      role === 'admin' ||
      (step === 'manager' && role === 'manager') ||
      (step === 'creator' && (role === 'creator' || role === 'manager'));
    if (!allowed) {
      throw new ForbiddenException(`This step requires role: ${step}`);
    }
    return this.applyDecision(approval, {
      ...input,
      author: input.author || userId,
    });
  }

  async listPendingInternal(agencyId: string, role: AgencyRole) {
    const stepRoles =
      role === 'owner' || role === 'admin'
        ? ['creator', 'manager']
        : role === 'manager'
          ? ['manager', 'creator']
          : ['creator'];
    return this.prisma.approvalRequest.findMany({
      where: {
        status: 'pending',
        stepRole: { in: stepRoles },
        post: { workspace: { agencyId } },
      },
      include: {
        post: {
          include: {
            workspace: { select: { id: true, clientName: true } },
            targets: { select: { platform: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async startChain(opts: {
    postId: string;
    workspaceId: string;
    chain: string[];
    clientEmail: string;
  }) {
    const chain = opts.chain.length ? opts.chain : ['client'];
    const stepRole = chain[0];
    const token = randomBytes(24).toString('hex');
    const reviewerEmail =
      stepRole === 'client'
        ? opts.clientEmail
        : `step:${stepRole}@internal.agencyflow`;
    return this.prisma.approvalRequest.create({
      data: {
        postId: opts.postId,
        token,
        reviewerEmail,
        stepIndex: 0,
        stepRole,
        chainJson: chain as unknown as Prisma.InputJsonValue,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
  }

  private async applyDecision(
    approval: {
      id: string;
      postId: string;
      reviewerEmail: string;
      stepIndex: number;
      stepRole: string;
      chainJson: unknown;
      post: {
        workspaceId: string;
        scheduledAt: Date | null;
        workspace: { agencyId: string };
      };
    },
    input: ApprovalDecisionInput,
  ) {
    const decidedAt = new Date();
    await this.prisma.approvalRequest.update({
      where: { id: approval.id },
      data: {
        status: input.decision,
        decidedAt,
      },
    });

    if (input.comment?.trim()) {
      await this.prisma.approvalComment.create({
        data: {
          approvalRequestId: approval.id,
          author: input.author?.trim() || approval.reviewerEmail,
          comment: input.comment.trim(),
        },
      });
    }

    const agencyId = approval.post.workspace.agencyId;
    const chain = this.parseChain(approval.chainJson);

    if (input.decision === 'rejected') {
      await this.prisma.post.update({
        where: { id: approval.postId },
        data: { status: 'draft' },
      });
      await this.prisma.notification.create({
        data: {
          agencyId,
          postId: approval.postId,
          type: 'approval.rejected',
          message: `${approval.stepRole} rejected post ${approval.postId}`,
        },
      });
      await this.automations?.runTrigger(agencyId, 'approval.rejected', {
        workspaceId: approval.post.workspaceId,
        postId: approval.postId,
        message: `Approval rejected at ${approval.stepRole} step`,
      });
      return { ok: true, status: 'rejected', nextStep: null };
    }

    const nextIndex = approval.stepIndex + 1;
    if (nextIndex < chain.length) {
      const nextRole = chain[nextIndex];
      let clientEmail = 'portal@client.local';
      if (nextRole === 'client') {
        const clientUser = await this.prisma.clientUser.findFirst({
          where: { workspaceId: approval.post.workspaceId },
          orderBy: { createdAt: 'asc' },
        });
        clientEmail = clientUser?.email ?? clientEmail;
      }
      const next = await this.prisma.approvalRequest.create({
        data: {
          postId: approval.postId,
          token: randomBytes(24).toString('hex'),
          reviewerEmail:
            nextRole === 'client'
              ? clientEmail
              : `step:${nextRole}@internal.agencyflow`,
          stepIndex: nextIndex,
          stepRole: nextRole,
          chainJson: chain as unknown as Prisma.InputJsonValue,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      });
      await this.prisma.notification.create({
        data: {
          agencyId,
          postId: approval.postId,
          type: 'approval.step',
          message: `Approved by ${approval.stepRole}. Next: ${nextRole}`,
        },
      });
      await this.prisma.post.update({
        where: { id: approval.postId },
        data: { status: 'pending_approval' },
      });
      return {
        ok: true,
        status: 'approved',
        nextStep: { role: nextRole, approvalId: next.id, token: next.token },
      };
    }

    const scheduledAt =
      approval.post.scheduledAt ?? new Date(Date.now() + 60_000);
    await this.prisma.post.update({
      where: { id: approval.postId },
      data: { status: 'scheduled', scheduledAt },
    });
    await this.queues.removePublishJob(approval.postId);
    await this.queues.enqueuePublish(
      {
        postId: approval.postId,
        agencyId,
        workspaceId: approval.post.workspaceId,
      },
      scheduledAt,
    );

    await this.prisma.notification.create({
      data: {
        agencyId,
        postId: approval.postId,
        type: 'approval.approved',
        message: `Final approval complete — post scheduled`,
      },
    });

    await this.automations?.runTrigger(agencyId, 'approval.approved', {
      workspaceId: approval.post.workspaceId,
      postId: approval.postId,
      message: 'Client/chain approved — publish queued',
    });

    await this.prisma.auditLog.create({
      data: {
        agencyId,
        action: 'approval.approved',
        entity: 'approval_request',
        entityId: approval.id,
        metadata: { postId: approval.postId, final: true },
      },
    });

    return { ok: true, status: 'approved', nextStep: null, scheduledAt };
  }
}
