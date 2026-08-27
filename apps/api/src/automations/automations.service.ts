import { Injectable } from '@nestjs/common';
import { AgencyRole, Prisma } from '@prisma/client';
import { CreateAutomationInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

type Action = {
  type: string;
  config?: Record<string, unknown>;
};

@Injectable()
export class AutomationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspacesService,
  ) {}

  list(agencyId: string) {
    return this.prisma.automation.findMany({
      where: { agencyId },
      include: { _count: { select: { runs: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(
    agencyId: string,
    userId: string,
    role: AgencyRole,
    input: CreateAutomationInput,
  ) {
    if (input.workspaceId) {
      await this.workspaces.assertAccess(
        agencyId,
        input.workspaceId,
        userId,
        role,
      );
    }
    return this.prisma.automation.create({
      data: {
        agencyId,
        workspaceId: input.workspaceId ?? null,
        name: input.name,
        trigger: input.trigger,
        enabled: input.enabled ?? true,
        actionsJson: input.actions as unknown as Prisma.InputJsonValue,
      },
    });
  }

  async toggle(agencyId: string, id: string, enabled: boolean) {
    const row = await this.prisma.automation.findFirst({
      where: { id, agencyId },
    });
    if (!row) return null;
    return this.prisma.automation.update({
      where: { id },
      data: { enabled },
    });
  }

  async runTrigger(
    agencyId: string,
    trigger: string,
    payload: {
      workspaceId?: string;
      postId?: string;
      message?: string;
    },
  ) {
    const automations = await this.prisma.automation.findMany({
      where: {
        agencyId,
        enabled: true,
        trigger,
        OR: [
          { workspaceId: null },
          ...(payload.workspaceId
            ? [{ workspaceId: payload.workspaceId }]
            : []),
        ],
      },
    });

    const results: Array<{ id: string; automationId: string; status: string }> =
      [];
    for (const auto of automations) {
      const actions = (auto.actionsJson as Action[]) ?? [];
      const logs: string[] = [];
      for (const action of actions) {
        if (action.type === 'notify') {
          await this.prisma.notification.create({
            data: {
              agencyId,
              postId: payload.postId,
              type: `automation.${trigger}`,
              message:
                payload.message ||
                `Automation “${auto.name}” ran (${action.type})`,
            },
          });
          logs.push('notify');
        } else if (action.type === 'slack' || action.type === 'whatsapp') {
          // Stub delivery — log only until webhook URLs configured
          logs.push(`${action.type}:stub`);
        } else if (action.type === 'generate_report' && payload.workspaceId) {
          const end = new Date();
          const start = new Date();
          start.setDate(1);
          start.setHours(0, 0, 0, 0);
          await this.prisma.clientReport.create({
            data: {
              workspaceId: payload.workspaceId,
              title: `Auto report · ${end.toLocaleDateString()}`,
              periodStart: start,
              periodEnd: end,
              summaryJson: {
                source: 'automation',
                trigger,
                postId: payload.postId ?? null,
              },
            },
          });
          logs.push('generate_report');
        } else if (action.type === 'auto_publish') {
          logs.push('auto_publish:already_handled_by_approval_flow');
        }
      }
      const run = await this.prisma.automationRun.create({
        data: {
          automationId: auto.id,
          status: 'completed',
          payloadJson: {
            trigger,
            ...payload,
            logs,
          } as unknown as Prisma.InputJsonValue,
        },
      });
      results.push(run);
    }
    return results;
  }
}
