import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgencyRole, DepartmentCode } from '@prisma/client';
import { CreateDepartmentInput } from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { canManageDepartments } from '../common/roles';
import { ForbiddenException } from '@nestjs/common';

const DEFAULT_DEPARTMENTS: Array<{ code: DepartmentCode; name: string }> = [
  { code: 'CONTENT', name: 'Content Team' },
  { code: 'CREATIVE', name: 'Creative Team' },
  { code: 'QA', name: 'QA / Review' },
  { code: 'ACCOUNTS', name: 'Account Management' },
  { code: 'PUBLISHING', name: 'Publishing' },
];

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async ensureDefaults(agencyId: string) {
    for (const d of DEFAULT_DEPARTMENTS) {
      await this.prisma.department.upsert({
        where: { agencyId_code: { agencyId, code: d.code } },
        create: { agencyId, code: d.code, name: d.name },
        update: {},
      });
    }
  }

  async list(agencyId: string) {
    await this.ensureDefaults(agencyId);
    return this.prisma.department.findMany({
      where: { agencyId },
      orderBy: { code: 'asc' },
      include: {
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true, role: true },
            },
          },
        },
      },
    });
  }

  async create(
    agencyId: string,
    actorUserId: string,
    actorRole: AgencyRole,
    input: CreateDepartmentInput,
  ) {
    if (!canManageDepartments(actorRole)) {
      throw new ForbiddenException('Cannot manage departments');
    }
    try {
      const dept = await this.prisma.department.create({
        data: {
          agencyId,
          name: input.name,
          code: input.code,
        },
      });
      await this.audit.write({
        agencyId,
        actorUserId,
        action: 'department.created',
        entity: 'department',
        entityId: dept.id,
        after: dept,
      });
      return dept;
    } catch {
      throw new ConflictException('Department code already exists');
    }
  }

  async addMember(
    agencyId: string,
    actorUserId: string,
    actorRole: AgencyRole,
    departmentId: string,
    userId: string,
  ) {
    if (!canManageDepartments(actorRole)) {
      throw new ForbiddenException('Cannot manage departments');
    }
    const dept = await this.prisma.department.findFirst({
      where: { id: departmentId, agencyId },
    });
    if (!dept) throw new NotFoundException('Department not found');

    const user = await this.prisma.user.findFirst({
      where: { id: userId, agencyId },
    });
    if (!user) throw new NotFoundException('User not found');

    const membership = await this.prisma.departmentMember.upsert({
      where: {
        departmentId_userId: { departmentId, userId },
      },
      create: { departmentId, userId },
      update: {},
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    await this.audit.write({
      agencyId,
      actorUserId,
      action: 'department.member_added',
      entity: 'department',
      entityId: departmentId,
      after: { userId },
    });

    return membership;
  }

  async removeMember(
    agencyId: string,
    actorUserId: string,
    actorRole: AgencyRole,
    departmentId: string,
    userId: string,
  ) {
    if (!canManageDepartments(actorRole)) {
      throw new ForbiddenException('Cannot manage departments');
    }
    const dept = await this.prisma.department.findFirst({
      where: { id: departmentId, agencyId },
    });
    if (!dept) throw new NotFoundException('Department not found');

    await this.prisma.departmentMember.deleteMany({
      where: { departmentId, userId },
    });

    await this.audit.write({
      agencyId,
      actorUserId,
      action: 'department.member_removed',
      entity: 'department',
      entityId: departmentId,
      after: { userId },
    });

    return { ok: true };
  }
}
