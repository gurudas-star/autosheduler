import 'dotenv/config';
import { Worker, Queue } from 'bullmq';
import IORedis from 'ioredis';
import {
  AiGenerateJob,
  NotifyEmailJob,
  PublishPostJob,
  QUEUE_NAMES,
  SlaEscalateJob,
} from '@agencyflow/shared';
import { processPublishJob } from './publish';
import { syncAnalytics } from './analytics-sync';
import { flagExpiringTokens } from './token-health';
import { processNotifyEmail } from './notify-email';
import { processSlaEscalation } from './sla-escalation';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
const connection = new IORedis(redisUrl, {
  maxRetriesPerRequest: null,
});

async function assertRedisVersion() {
  const info = await connection.info('server');
  const match = info.match(/redis_version:(\d+)\.(\d+)\.(\d+)/);
  const major = match ? Number(match[1]) : 0;
  const version = match ? `${match[1]}.${match[2]}.${match[3]}` : 'unknown';
  console.log(`Redis ${version} @ ${redisUrl}`);
  if (major < 5) {
    throw new Error(
      `BullMQ requires Redis >= 5 (got ${version}). Use Redis 7/8, not Windows Redis 3.x.`,
    );
  }
}

const notifyEmailQueue = new Queue<NotifyEmailJob>(QUEUE_NAMES.NOTIFY_EMAIL, {
  connection,
});

const publishWorker = new Worker<PublishPostJob>(
  QUEUE_NAMES.PUBLISH_POST,
  async (job) => processPublishJob(job.data),
  {
    connection,
    concurrency: 2,
  },
);

publishWorker.on('failed', (job, err) => {
  console.error('[publish-post] failed', job?.id, err.message);
});

publishWorker.on('completed', (job) => {
  console.log('[publish-post] completed', job.id);
});

new Worker<AiGenerateJob>(
  QUEUE_NAMES.AI_GENERATE,
  async (job) => {
    console.log('[ai-generate] received', job.data.generationId);
    // Caption generation runs synchronously in API for MVP; queue reserved for bulk.
    return { ok: true };
  },
  { connection },
);

const notifyEmailWorker = new Worker<NotifyEmailJob>(
  QUEUE_NAMES.NOTIFY_EMAIL,
  async (job) => processNotifyEmail(job.data),
  { connection, concurrency: 4 },
);

notifyEmailWorker.on('failed', (job, err) => {
  console.error('[notify-email] failed', job?.id, err.message);
});

notifyEmailWorker.on('completed', (job) => {
  console.log('[notify-email] completed', job.id);
});

const analyticsQueue = new Queue(QUEUE_NAMES.ANALYTICS_SYNC, { connection });
const tokenQueue = new Queue(QUEUE_NAMES.TOKEN_HEALTH, { connection });
const slaQueue = new Queue<SlaEscalateJob>(QUEUE_NAMES.SLA_ESCALATE, {
  connection,
});

async function registerRepeatables() {
  await analyticsQueue.add(
    'sync',
    {},
    {
      repeat: { every: 6 * 60 * 60 * 1000 },
      jobId: 'analytics-sync-repeat',
    },
  );
  await tokenQueue.add(
    'scan',
    {},
    {
      repeat: { every: 7 * 24 * 60 * 60 * 1000 },
      jobId: 'token-health-repeat',
    },
  );
  await slaQueue.add(
    'scan',
    { triggeredBy: 'cron' },
    {
      repeat: { every: 5 * 60 * 1000 },
      jobId: 'sla-escalate-repeat',
    },
  );
}

new Worker(QUEUE_NAMES.ANALYTICS_SYNC, async () => syncAnalytics(), {
  connection,
});

new Worker(QUEUE_NAMES.TOKEN_HEALTH, async () => flagExpiringTokens(), {
  connection,
});

const slaWorker = new Worker<SlaEscalateJob>(
  QUEUE_NAMES.SLA_ESCALATE,
  async (job) => {
    const result = await processSlaEscalation({
      agencyId: job.data.agencyId,
      notifyEmailQueue,
    });
    console.log(
      `[sla-escalate] scanned=${result.scanned} escalated=${result.escalated} skipped=${result.skipped}`,
    );
    return result;
  },
  { connection, concurrency: 1 },
);

slaWorker.on('failed', (job, err) => {
  console.error('[sla-escalate] failed', job?.id, err.message);
});

slaWorker.on('completed', (job) => {
  console.log('[sla-escalate] completed', job.id);
});

assertRedisVersion()
  .then(() => registerRepeatables())
  .then(() => {
    console.log('AgencyFlow worker online');
    console.log('Queues:', Object.values(QUEUE_NAMES).join(', '));
  })
  .catch((err) => {
    console.error('Worker startup failed', err);
    process.exit(1);
  });
