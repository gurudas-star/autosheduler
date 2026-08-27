import { Queue } from 'bullmq';
import { NotifyEmailJob } from '@agencyflow/shared';
import { prisma } from './db';
import {
  DEFAULT_ESCALATE_AFTER_HOURS,
  OPEN_TASK_STATUSES,
  resolveEscalationLevels,
} from './sla-escalation-logic';

export type SlaScanResult = {
  scanned: number;
  escalated: number;
  skipped: number;
  levels: Array<{ taskId: string; level: number; notifiedUserId: string | null }>;
};

type NotifyEmailQueue = Queue<NotifyEmailJob>;

/**
 * Scan overdue open WorkflowTasks and escalate:
 * L1 → assignee (or node role users)
 * L2 → workspace AM, else agency owner/admin
 * Writes EscalationLog (unique taskId+level) to avoid spam.
 */
export async function processSlaEscalation(
  opts: {
    agencyId?: string;
    now?: Date;
    notifyEmailQueue?: NotifyEmailQueue;
  } = {},
): Promise<SlaScanResult> {
  const now = opts.now ?? new Date();
  const openStatuses = [...OPEN_TASK_STATUSES];

  const overdue = await prisma.workflowTask.findMany({
    where: {
      ...(opts.agencyId ? { agencyId: opts.agencyId } : {}),
      status: { in: openStatuses },
      dueAt: { lt: now },
    },
    include: {
      assignedUser: { select: { id: true, email: true, name: true } },
      node: {
        select: {
          key: true,
          name: true,
          assignedRole: true,
          assignedDepartmentCode: true,
        },
      },
      instance: {
        select: {
          workspaceId: true,
          contentItem: { select: { id: true, title: true } },
          workspace: {
            select: {
              clientName: true,
              accountManagerUserId: true,
              accountManager: {
                select: { id: true, email: true, name: true },
              },
            },
          },
        },
      },
      escalationLogs: { select: { level: true } },
    },
    take: 200,
    orderBy: { dueAt: 'asc' },
  });

  const result: SlaScanResult = {
    scanned: overdue.length,
    escalated: 0,
    skipped: 0,
    levels: [],
  };

  for (const task of overdue) {
    const escalateAfter = await resolveEscalateAfterHours(
      task.agencyId,
      task.node.key,
      task.node.assignedDepartmentCode,
    );
    const needed = resolveEscalationLevels(task.dueAt, now, escalateAfter);
    const already = new Set(task.escalationLogs.map((e) => e.level));

    for (const level of needed) {
      if (already.has(level)) {
        result.skipped += 1;
        continue;
      }

      const recipient = await resolveRecipient(task, level);
      if (!recipient) {
        result.skipped += 1;
        continue;
      }

      const title = task.instance.contentItem.title;
      const client = task.instance.workspace.clientName;
      const nodeName = task.node.name;
      const dueLabel = task.dueAt?.toISOString() ?? '';
      const levelLabel = level === 1 ? 'overdue' : 'escalated';
      const message =
        level === 1
          ? `SLA ${levelLabel}: "${title}" (${client}) is past due at ${nodeName}.`
          : `SLA ${levelLabel}: "${title}" (${client}) still open at ${nodeName} — please intervene.`;

      try {
        await prisma.escalationLog.create({
          data: {
            agencyId: task.agencyId,
            taskId: task.id,
            level,
            notifiedUserId: recipient.id,
            message,
          },
        });
      } catch {
        // Unique constraint race — already escalated
        result.skipped += 1;
        continue;
      }

      const notification = await prisma.notification.create({
        data: {
          agencyId: task.agencyId,
          userId: recipient.id,
          type: 'workflow.sla_breach',
          templateKey: 'workflow.sla_breach',
          message,
          entityType: 'workflow_task',
          entityId: task.id,
          payloadJson: {
            level,
            taskId: task.id,
            contentItemId: task.instance.contentItem.id,
            nodeKey: task.node.key,
            dueAt: dueLabel,
            title,
            clientName: client,
          },
          emailStatus: 'pending',
        },
      });

      if (opts.notifyEmailQueue && recipient.email) {
        try {
          await opts.notifyEmailQueue.add(
            'send',
            {
              notificationId: notification.id,
              agencyId: task.agencyId,
              to: recipient.email,
              subject: `[AgencyFlow] SLA ${levelLabel}: ${title}`,
              body: message,
              templateKey: 'workflow.sla_breach',
            },
            { attempts: 2, removeOnComplete: 100, removeOnFail: 100 },
          );
        } catch {
          await prisma.notification.update({
            where: { id: notification.id },
            data: { emailStatus: 'stubbed_inline' },
          });
        }
      } else {
        await prisma.notification.update({
          where: { id: notification.id },
          data: { emailStatus: 'skipped' },
        });
      }

      result.escalated += 1;
      result.levels.push({
        taskId: task.id,
        level,
        notifiedUserId: recipient.id,
      });
      already.add(level);
    }
  }

  return result;
}

async function resolveEscalateAfterHours(
  agencyId: string,
  nodeKey: string,
  departmentCode: string | null,
): Promise<number> {
  const rules = await prisma.slaRule.findMany({
    where: { agencyId, isActive: true },
  });
  const byNodeDept = rules.find(
    (r) =>
      r.nodeKey === nodeKey &&
      (departmentCode ? r.departmentCode === departmentCode : !r.departmentCode),
  );
  if (byNodeDept) return byNodeDept.escalateAfterHours;
  const byNode = rules.find((r) => r.nodeKey === nodeKey && !r.departmentCode);
  if (byNode) return byNode.escalateAfterHours;
  const agencyDefault = rules.find((r) => !r.nodeKey && !r.departmentCode);
  return agencyDefault?.escalateAfterHours ?? DEFAULT_ESCALATE_AFTER_HOURS;
}

async function resolveRecipient(
  task: {
    agencyId: string;
    assignedUserId: string | null;
    assignedUser: { id: string; email: string; name: string } | null;
    node: { assignedRole: string | null };
    instance: {
      workspace: {
        accountManagerUserId: string | null;
        accountManager: { id: string; email: string; name: string } | null;
      };
    };
  },
  level: number,
): Promise<{ id: string; email: string; name: string } | null> {
  if (level === 1) {
    if (task.assignedUser) return task.assignedUser;
    if (task.node.assignedRole) {
      const user = await prisma.user.findFirst({
        where: {
          agencyId: task.agencyId,
          role: task.node.assignedRole as never,
        },
        select: { id: true, email: true, name: true },
        orderBy: { createdAt: 'asc' },
      });
      if (user) return user;
    }
    return null;
  }

  // Level 2 — AM then owner/admin
  if (task.instance.workspace.accountManager) {
    return task.instance.workspace.accountManager;
  }
  const lead = await prisma.user.findFirst({
    where: {
      agencyId: task.agencyId,
      role: { in: ['owner', 'admin', 'account_manager', 'manager'] },
    },
    select: { id: true, email: true, name: true },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
  });
  return lead;
}
