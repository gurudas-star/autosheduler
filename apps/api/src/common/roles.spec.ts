import {
  canInviteMembers,
  canManageDepartments,
  CLIENT_MANAGER_ROLES,
  workspaceRoleForAgencyRole,
} from './roles';

describe('roles helpers (Phase 1)', () => {
  it('allows admins to invite and manage departments', () => {
    expect(canInviteMembers('owner')).toBe(true);
    expect(canInviteMembers('admin')).toBe(true);
    expect(canInviteMembers('content')).toBe(false);
    expect(canManageDepartments('admin')).toBe(true);
    expect(canManageDepartments('qa')).toBe(false);
  });

  it('treats account_manager as client manager', () => {
    expect(CLIENT_MANAGER_ROLES).toContain('account_manager');
    expect(workspaceRoleForAgencyRole('account_manager')).toBe('manager');
    expect(workspaceRoleForAgencyRole('content')).toBe('creator');
  });
});
