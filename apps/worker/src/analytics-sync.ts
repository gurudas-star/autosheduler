import { prisma } from './db';
import { decryptToken } from './encryption';

export async function syncAnalytics() {
  const targets = await prisma.postPlatformTarget.findMany({
    where: { publishStatus: 'published', platformPostId: { not: null } },
    include: { socialAccount: true },
    take: 200,
  });

  let written = 0;
  for (const target of targets) {
    const token = decryptToken(target.socialAccount.accessTokenEnc);
    let likes = 0;
    let comments = 0;
    let views = 0;
    let shares = 0;

    if (token.startsWith('stub-')) {
      likes = Math.floor(Math.random() * 50);
      comments = Math.floor(Math.random() * 10);
      views = Math.floor(Math.random() * 500);
      shares = Math.floor(Math.random() * 5);
    } else if (target.platform === 'youtube' && target.platformPostId) {
      try {
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${target.platformPostId}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        const json = (await res.json()) as {
          items?: Array<{
            statistics?: {
              viewCount?: string;
              likeCount?: string;
              commentCount?: string;
            };
          }>;
        };
        const stats = json.items?.[0]?.statistics;
        views = Number(stats?.viewCount ?? 0);
        likes = Number(stats?.likeCount ?? 0);
        comments = Number(stats?.commentCount ?? 0);
      } catch {
        continue;
      }
    } else if (target.platformPostId) {
      try {
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${target.platformPostId}/insights?metric=impressions,reach,likes,comments,shares&access_token=${token}`,
        );
        const json = (await res.json()) as {
          data?: Array<{ name: string; values?: Array<{ value: number }> }>;
        };
        for (const row of json.data ?? []) {
          const value = row.values?.[0]?.value ?? 0;
          if (row.name.includes('like')) likes = value;
          if (row.name.includes('comment')) comments = value;
          if (row.name.includes('impression') || row.name.includes('reach')) {
            views = value;
          }
          if (row.name.includes('share')) shares = value;
        }
      } catch {
        continue;
      }
    }

    await prisma.analyticsSnapshot.create({
      data: {
        postPlatformTargetId: target.id,
        likes,
        comments,
        views,
        shares,
      },
    });
    written += 1;
  }

  return { written };
}
