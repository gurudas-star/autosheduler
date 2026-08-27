import { NotificationsService } from './notifications.service';

describe('NotificationsService.interpolate', () => {
  const svc = Object.create(NotificationsService.prototype) as NotificationsService;

  it('replaces {{vars}}', () => {
    expect(
      svc.interpolate('Hello {{name}} — {{action}}', {
        name: 'Priya',
        action: 'APPROVE',
      }),
    ).toBe('Hello Priya — APPROVE');
  });

  it('uses empty string for missing keys', () => {
    expect(svc.interpolate('x={{missing}}', {})).toBe('x=');
  });
});
