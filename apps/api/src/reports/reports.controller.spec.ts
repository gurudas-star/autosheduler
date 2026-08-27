import { Reflector } from '@nestjs/core';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ROLES_KEY } from '../auth/roles.decorator';

describe('ReportsController', () => {
  let controller: ReportsController;
  let service: jest.Mocked<ReportsService>;
  const reflector = new Reflector();

  beforeEach(() => {
    service = {
      productivity: jest.fn(),
      approvals: jest.fn(),
      publishing: jest.fn(),
      team: jest.fn(),
      list: jest.fn(),
      generateMonthly: jest.fn(),
      get: jest.fn(),
    } as unknown as jest.Mocked<ReportsService>;

    controller = new ReportsController(service);
  });

  const mockUser = {
    sub: 'user-1',
    agencyId: 'agency-1',
    role: 'owner' as const,
    email: 'owner@example.com',
  };

  it('productivity delegates to service with parsed days', async () => {
    service.productivity.mockResolvedValue({
      days: 30,
      createdContent: 10,
      completedTasks: 5,
      decisions: 8,
      byStatus: [],
    });

    const res = await controller.productivity(mockUser, '30');
    expect(service.productivity).toHaveBeenCalledWith('agency-1', 'user-1', 'owner', 30);
    expect(res.createdContent).toBe(10);
  });

  it('approvals delegates to service', async () => {
    service.approvals.mockResolvedValue({
      days: 7,
      byDecision: [],
      recent: [],
    });

    await controller.approvals(mockUser, '7');
    expect(service.approvals).toHaveBeenCalledWith('agency-1', 'user-1', 'owner', 7);
  });

  it('publishing delegates to service', async () => {
    service.publishing.mockResolvedValue({
      days: 90,
      byStatus: [],
      byPlatform: [],
      recent: [],
    });

    await controller.publishing(mockUser, '90');
    expect(service.publishing).toHaveBeenCalledWith('agency-1', 'user-1', 'owner', 90);
  });

  it('team delegates to service', async () => {
    service.team.mockResolvedValue({
      days: 30,
      members: [],
    });

    await controller.team(mockUser, '30');
    expect(service.team).toHaveBeenCalledWith('agency-1', 'user-1', 'owner', 30);
  });

  it('verifies owner, admin, account_manager roles are attached to endpoints', () => {
    const productivityRoles = reflector.get<string[]>(ROLES_KEY, controller.productivity);
    const approvalsRoles = reflector.get<string[]>(ROLES_KEY, controller.approvals);
    const publishingRoles = reflector.get<string[]>(ROLES_KEY, controller.publishing);
    const teamRoles = reflector.get<string[]>(ROLES_KEY, controller.team);

    const allowed = ['owner', 'admin', 'account_manager'];
    expect(productivityRoles).toEqual(allowed);
    expect(approvalsRoles).toEqual(allowed);
    expect(publishingRoles).toEqual(allowed);
    expect(teamRoles).toEqual(allowed);
  });
});
