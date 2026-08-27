import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from './roles.decorator';

function mockContext(user?: { role: string }): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  it('allows when no roles required', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(mockContext({ role: 'creator' }))).toBe(true);
  });

  it('allows matching role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['owner', 'admin']);
    expect(guard.canActivate(mockContext({ role: 'admin' }))).toBe(true);
  });

  it('rejects mismatched role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['owner']);
    expect(() => guard.canActivate(mockContext({ role: 'creator' }))).toThrow(
      ForbiddenException,
    );
  });

  it('rejects missing user', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['owner']);
    expect(() => guard.canActivate(mockContext(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('uses ROLES_KEY metadata key', () => {
    expect(ROLES_KEY).toBe('roles');
  });
});
