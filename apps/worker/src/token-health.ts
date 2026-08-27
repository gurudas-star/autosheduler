import { prisma } from './db';

export async function flagExpiringTokens() {
  const inSevenDays = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const result = await prisma.socialAccount.updateMany({
    where: {
      status: 'connected',
      tokenExpiresAt: { lte: inSevenDays, not: null },
    },
    data: { status: 'expiring' },
  });
  return { flagged: result.count };
}
