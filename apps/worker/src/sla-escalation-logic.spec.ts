import {
  DEFAULT_ESCALATE_AFTER_HOURS,
  isOpenTaskStatus,
  resolveEscalationLevels,
} from './sla-escalation-logic';

describe('SLA escalation logic', () => {
  const now = new Date('2026-08-17T12:00:00.000Z');

  it('returns no levels when dueAt is null', () => {
    expect(resolveEscalationLevels(null, now)).toEqual([]);
  });

  it('returns no levels when not yet due', () => {
    const due = new Date('2026-08-17T13:00:00.000Z');
    expect(resolveEscalationLevels(due, now)).toEqual([]);
  });

  it('returns level 1 when past due but within escalate window', () => {
    const due = new Date('2026-08-17T11:00:00.000Z');
    expect(resolveEscalationLevels(due, now, DEFAULT_ESCALATE_AFTER_HOURS)).toEqual([
      1,
    ]);
  });

  it('returns level 1 and 2 when past escalateAfterHours', () => {
    const due = new Date('2026-08-17T09:00:00.000Z'); // 3h overdue
    expect(resolveEscalationLevels(due, now, 2)).toEqual([1, 2]);
  });

  it('treats open statuses correctly', () => {
    expect(isOpenTaskStatus('REVIEW')).toBe(true);
    expect(isOpenTaskStatus('REWORK')).toBe(true);
    expect(isOpenTaskStatus('COMPLETED')).toBe(false);
    expect(isOpenTaskStatus('CANCELLED')).toBe(false);
  });
});
