import { GoneException, NotFoundException } from '@nestjs/common';
import { ApprovalsService } from './approvals.service';

describe('ApprovalsService token validation', () => {
  const queues = {
    enqueuePublish: jest.fn(),
  };

  function makeService(approval: unknown) {
    const prisma = {
      approvalRequest: {
        findUnique: jest.fn().mockResolvedValue(approval),
        update: jest.fn().mockResolvedValue(approval),
      },
      approvalComment: { create: jest.fn() },
      post: { update: jest.fn() },
      notification: { create: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    return new ApprovalsService(prisma as never, queues as never);
  }

  it('throws NotFound for unknown token', async () => {
    const svc = makeService(null);
    await expect(svc.getByToken('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('throws Gone for expired token', async () => {
    const svc = makeService({
      id: 'a1',
      status: 'pending',
      expiresAt: new Date(Date.now() - 1000),
      post: { workspace: { agencyId: 'ag' } },
    });
    await expect(svc.getByToken('expired')).rejects.toBeInstanceOf(
      GoneException,
    );
  });

  it('returns approval when valid', async () => {
    const approval = {
      id: 'a1',
      status: 'pending',
      expiresAt: new Date(Date.now() + 60_000),
      post: { workspace: { agencyId: 'ag' } },
    };
    const svc = makeService(approval);
    await expect(svc.getByToken('ok')).resolves.toEqual(approval);
  });
});
