import { ApprovalDecisionKind } from '@prisma/client';

describe('approval decision kinds (Phase 3)', () => {
  it('supports approve / reject / request changes', () => {
    const kinds: ApprovalDecisionKind[] = [
      'APPROVE',
      'REJECT',
      'REQUEST_CHANGES',
    ];
    expect(kinds).toHaveLength(3);
  });
});
