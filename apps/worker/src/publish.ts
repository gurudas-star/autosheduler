import { PublishPostJob } from '@agencyflow/shared';
import { prisma } from './db';
import { decryptToken } from './encryption';
import { publishMeta } from './platforms/meta';
import { publishYouTubeShort } from './platforms/youtube';
import { publishLinkedIn } from './platforms/linkedin';

export type PublishAttemptResult = {
  ok: boolean;
  failedTargets: string[];
};

function mediaKind(
  mimeType?: string | null,
  type?: string | null,
): 'image' | 'video' {
  if (type === 'image' || mimeType?.startsWith('image/')) return 'image';
  return 'video';
}

export async function processPublishJob(
  job: PublishPostJob,
): Promise<PublishAttemptResult> {
  const post = await prisma.post.findUnique({
    where: { id: job.postId },
    include: {
      mediaAsset: true,
      targets: { include: { socialAccount: true } },
      workspace: true,
    },
  });

  if (!post) {
    throw new Error(`Post ${job.postId} not found`);
  }
  if (!['scheduled', 'publishing', 'failed'].includes(post.status)) {
    return { ok: true, failedTargets: [] };
  }

  await prisma.post.update({
    where: { id: post.id },
    data: { status: 'publishing' },
  });

  const failedTargets: string[] = [];
  const mediaUrl = post.mediaAsset?.storageUrl ?? '';
  const kind = mediaKind(post.mediaAsset?.mimeType, post.mediaAsset?.type);
  const format =
    post.contentFormat === 'feed' || post.contentFormat === 'short'
      ? post.contentFormat
      : 'reel';

  for (const target of post.targets) {
    if (target.publishStatus === 'published') continue;
    await prisma.postPlatformTarget.update({
      where: { id: target.id },
      data: { publishStatus: 'publishing', error: null },
    });

    try {
      const token = decryptToken(target.socialAccount.accessTokenEnc);
      let result;
      if (target.platform === 'youtube') {
        if (kind !== 'video') {
          throw new Error('YouTube Shorts require a video');
        }
        result = await publishYouTubeShort({
          accessToken: token,
          videoUrl: mediaUrl,
          title: target.caption.slice(0, 100) || 'Short',
          description: `${target.caption}\n${target.hashtags}`,
        });
      } else if (target.platform === 'linkedin') {
        result = await publishLinkedIn({
          accessToken: token,
          externalAccountId: target.socialAccount.externalAccountId,
          caption: `${target.caption}\n${target.hashtags}`.trim(),
          mediaUrl: mediaUrl || undefined,
        });
      } else {
        const metaFormat = format === 'feed' ? 'feed' : 'reel';
        if (metaFormat === 'reel' && kind !== 'video') {
          throw new Error('Reels require a video file');
        }
        result = await publishMeta({
          accessToken: token,
          externalAccountId: target.socialAccount.externalAccountId,
          platform: target.platform,
          mediaUrl,
          caption: `${target.caption}\n${target.hashtags}`.trim(),
          contentFormat: metaFormat,
          mediaKind: kind,
        });
      }

      await prisma.postPlatformTarget.update({
        where: { id: target.id },
        data: {
          publishStatus: 'published',
          platformPostId: result.platformPostId,
          permalink: result.permalink,
          publishedAt: new Date(),
          error: null,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Publish failed';
      failedTargets.push(target.id);
      await prisma.postPlatformTarget.update({
        where: { id: target.id },
        data: { publishStatus: 'failed', error: message },
      });
    }
  }

  if (failedTargets.length > 0) {
    await prisma.post.update({
      where: { id: post.id },
      data: { status: 'failed' },
    });
    await prisma.publishingQueueItem.updateMany({
      where: {
        postId: post.id,
        agencyId: job.agencyId,
        status: { in: ['scheduled', 'publishing', 'pending'] },
      },
      data: {
        status: 'failed',
        error: `Publish failed for ${failedTargets.length} target(s)`,
      },
    });
    await prisma.notification.create({
      data: {
        agencyId: job.agencyId,
        postId: post.id,
        type: 'publish.failed',
        message: `Publish failed for post ${post.id} (${failedTargets.length} target(s))`,
      },
    });
    await prisma.auditLog.create({
      data: {
        agencyId: job.agencyId,
        action: 'publish.failed',
        entity: 'post',
        entityId: post.id,
        metadata: { failedTargets },
      },
    });
    throw new Error(`Publish failed for targets: ${failedTargets.join(',')}`);
  }

  await prisma.post.update({
    where: { id: post.id },
    data: { status: 'published' },
  });

  const targetsNow = await prisma.postPlatformTarget.findMany({
    where: { postId: post.id },
  });
  for (const t of targetsNow) {
    await prisma.publishingQueueItem.updateMany({
      where: {
        postId: post.id,
        agencyId: job.agencyId,
        platform: t.platform,
      },
      data: {
        status: 'published',
        publishedUrl: t.permalink,
        error: null,
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      agencyId: job.agencyId,
      action: 'publish.succeeded',
      entity: 'post',
      entityId: post.id,
    },
  });

  return { ok: true, failedTargets: [] };
}

/** Pure helper used by unit tests for retry decision */
export function shouldRetryPublish(attempt: number, maxAttempts = 3): boolean {
  return attempt < maxAttempts;
}

export function backoffMs(attempt: number, base = 30_000): number {
  return base * 2 ** Math.max(0, attempt - 1);
}
