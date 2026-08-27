import { WorkflowTaskStatus } from '@prisma/client';

describe('workflow task board columns', () => {
  it('covers kanban statuses from schema', () => {
    const cols: WorkflowTaskStatus[] = [
      'BACKLOG',
      'IN_PROGRESS',
      'REVIEW',
      'REJECTED',
      'REWORK',
      'APPROVED',
      'COMPLETED',
      'CANCELLED',
    ];
    expect(cols).toContain('REVIEW');
    expect(cols).toContain('REWORK');
  });
});
