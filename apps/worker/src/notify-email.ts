import { NotifyEmailJob } from '@agencyflow/shared';
import { prisma } from './db';

/**
 * Phase 5: console-stub email delivery.
 * Swap body for SMTP/Resend when EMAIL_PROVIDER !== 'stub'.
 */
export async function processNotifyEmail(job: NotifyEmailJob) {
  const provider = process.env.EMAIL_PROVIDER ?? 'stub';
  console.log(
    `[notify-email:${provider}] to=${job.to} template=${job.templateKey} notificationId=${job.notificationId}`,
  );
  console.log(`[notify-email:${provider}] subject=${job.subject}`);
  console.log(`[notify-email:${provider}] body=${job.body}`);

  await prisma.notification.updateMany({
    where: {
      id: job.notificationId,
      agencyId: job.agencyId,
    },
    data: {
      emailStatus: provider === 'stub' ? 'stubbed' : 'sent',
    },
  });

  return { ok: true, provider, notificationId: job.notificationId };
}
