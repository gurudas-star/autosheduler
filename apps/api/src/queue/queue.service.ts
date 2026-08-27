import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import {
  AiGenerateJob,
  NotifyEmailJob,
  PublishPostJob,
  QUEUE_NAMES,
  SlaEscalateJob,
} from '@agencyflow/shared';

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  private readonly connection: IORedis;
  readonly publishQueue: Queue<PublishPostJob>;
  readonly aiQueue: Queue<AiGenerateJob>;
  readonly notifyEmailQueue: Queue<NotifyEmailJob>;
  readonly slaQueue: Queue<SlaEscalateJob>;

  constructor() {
    this.connection = new IORedis(this.redisUrl, {
      maxRetriesPerRequest: null,
      connectTimeout: 10_000,
      retryStrategy: (times) => Math.min(times * 500, 3000),
    });
    this.publishQueue = new Queue(QUEUE_NAMES.PUBLISH_POST, {
      connection: this.connection,
    });
    this.aiQueue = new Queue(QUEUE_NAMES.AI_GENERATE, {
      connection: this.connection,
    });
    this.notifyEmailQueue = new Queue(QUEUE_NAMES.NOTIFY_EMAIL, {
      connection: this.connection,
    });
    this.slaQueue = new Queue(QUEUE_NAMES.SLA_ESCALATE, {
      connection: this.connection,
    });
  }

  async enqueuePublish(job: PublishPostJob, scheduledAt: Date) {
    const delay = Math.max(0, scheduledAt.getTime() - Date.now());
    await this.publishQueue.add('publish', job, {
      delay,
      jobId: `publish-${job.postId}`,
      attempts: 3,
      backoff: { type: 'exponential', delay: 30_000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    });
  }

  async removePublishJob(postId: string) {
    const job = await this.publishQueue.getJob(`publish-${postId}`);
    if (job) {
      await job.remove();
    }
  }

  async enqueueAi(job: AiGenerateJob) {
    await this.aiQueue.add('generate', job, {
      attempts: 2,
      removeOnComplete: 50,
    });
  }

  async enqueueNotifyEmail(job: NotifyEmailJob) {
    await this.notifyEmailQueue.add('send', job, {
      attempts: 2,
      removeOnComplete: 100,
      removeOnFail: 100,
    });
  }

  async enqueueSlaScan(job: SlaEscalateJob = { triggeredBy: 'manual' }) {
    await this.slaQueue.add('scan', job, {
      attempts: 1,
      removeOnComplete: 50,
      removeOnFail: 50,
    });
  }

  async onModuleInit() {
    Promise.race([
      this.connection.info('server'),
      new Promise<string>((_, reject) => setTimeout(() => reject(new Error('Redis info timeout')), 2000)),
    ])
      .then((info) => {
        const match = info.match(/redis_version:(\d+)\.(\d+)\.(\d+)/);
        const major = match ? Number(match[1]) : 0;
        const version = match ? `${match[1]}.${match[2]}.${match[3]}` : 'unknown';
        this.logger.log(`Redis ${version} @ ${this.redisUrl}`);
        if (major < 5) {
          this.logger.error(
            `BullMQ requires Redis >= 5 (got ${version}). Publish/email will fall back to inline stub.`,
          );
        }
      })
      .catch((err) => {
        this.logger.warn(
          `Redis info check bypassed at ${this.redisUrl}: ${(err as Error).message}`,
        );
      });
  }

  async onModuleDestroy() {
    await this.publishQueue.close();
    await this.aiQueue.close();
    await this.notifyEmailQueue.close();
    await this.slaQueue.close();
    await this.connection.quit();
  }
}
