import { AgencyRole } from '@prisma/client';

/** Full org visibility (all clients). */
export const AGENCY_WIDE_ROLES: AgencyRole[] = ['owner', 'admin'];

/** Can create/manage clients without needing workspace membership. */
export const CLIENT_MANAGER_ROLES: AgencyRole[] = [
  'owner',
  'admin',
  'account_manager',
  'manager',
];

export function canManageAgency(role: AgencyRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canManageBilling(role: AgencyRole): boolean {
  return role === 'owner';
}

export function canInviteMembers(role: AgencyRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canManageDepartments(role: AgencyRole): boolean {
  return role === 'owner' || role === 'admin';
}

/** Workspace membership role used when attaching staff to a client. */
export function workspaceRoleForAgencyRole(
  role: AgencyRole,
): 'manager' | 'creator' {
  if (
    role === 'manager' ||
    role === 'account_manager' ||
    role === 'admin'
  ) {
    return 'manager';
  }
  return 'creator';
}
