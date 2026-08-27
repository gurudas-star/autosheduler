import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import {
  ChangePasswordInput,
  ForgotPasswordInput,
  JwtPayload,
  LoginInput,
  ResetPasswordInput,
  SignupInput,
} from '@agencyflow/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DepartmentsService } from '../departments/departments.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly departments: DepartmentsService,
  ) {}

  async signup(input: SignupInput) {
    const existingSlug = await this.prisma.agency.findUnique({
      where: { slug: input.agencySlug },
    });
    if (existingSlug) {
      throw new ConflictException('Agency slug already taken');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const agency = await this.prisma.agency.create({
      data: {
        name: input.agencyName,
        slug: input.agencySlug,
        brandingJson: {
          logoUrl: null,
          primaryColor: '#0F766E',
          accentColor: '#F59E0B',
        },
        users: {
          create: {
            email: input.email.toLowerCase(),
            name: input.name,
            passwordHash,
            role: 'owner',
          },
        },
      },
      include: { users: true },
    });

    await this.departments.ensureDefaults(agency.id);

    const user = agency.users[0];
    await this.audit.write({
      agencyId: agency.id,
      actorUserId: user.id,
      action: 'agency.created',
      entity: 'agency',
      entityId: agency.id,
      after: { slug: agency.slug, name: agency.name },
    });

    const token = await this.signUser(user.id, user.email, agency.id, user.role);
    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        agencyId: agency.id,
      },
      agency: {
        id: agency.id,
        name: agency.name,
        slug: agency.slug,
        plan: agency.plan,
        brandingJson: agency.brandingJson,
      },
    };
  }

  async login(input: LoginInput) {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email.toLowerCase() },
      include: { agency: true },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const token = await this.signUser(
      user.id,
      user.email,
      user.agencyId,
      user.role,
    );
    return {
      accessToken: token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        agencyId: user.agencyId,
      },
      agency: {
        id: user.agency.id,
        name: user.agency.name,
        slug: user.agency.slug,
        plan: user.agency.plan,
        brandingJson: user.agency.brandingJson,
      },
    };
  }

  async me(userId: string, agencyId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, agencyId },
      include: {
        agency: true,
        departmentMemberships: {
          include: { department: { select: { id: true, code: true, name: true } } },
        },
      },
    });
    if (!user) {
      throw new UnauthorizedException();
    }
    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        agencyId: user.agencyId,
        departments: user.departmentMemberships.map((m) => m.department),
      },
      agency: {
        id: user.agency.id,
        name: user.agency.name,
        slug: user.agency.slug,
        plan: user.agency.plan,
        brandingJson: user.agency.brandingJson,
        showPoweredBy: user.agency.showPoweredBy,
        customDomain: user.agency.customDomain,
      },
    };
  }

  /**
   * Always returns generic message. Token returned only when APP_EXPOSE_RESET_TOKEN=true (local/dev).
   */
  async forgotPassword(input: ForgotPasswordInput) {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email.toLowerCase() },
    });
    const generic = {
      ok: true,
      message:
        'If an account exists for that email, a reset link has been sent.',
    };
    if (!user) return generic;

    const raw = randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(raw);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await this.prisma.passwordResetToken.create({
      data: {
        agencyId: user.agencyId,
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await this.audit.write({
      agencyId: user.agencyId,
      actorUserId: user.id,
      action: 'auth.password_reset_requested',
      entity: 'user',
      entityId: user.id,
    });

    const webUrl =
      this.config.get<string>('WEB_URL') ?? 'http://localhost:3000';
    const resetUrl = `${webUrl}/reset-password?token=${raw}`;

    // Email delivery ships in Phase 5 — log for local ops
    console.info(`[auth] password reset link for ${user.email}: ${resetUrl}`);

    const expose =
      this.config.get<string>('APP_EXPOSE_RESET_TOKEN') === 'true';
    return expose
      ? { ...generic, resetToken: raw, resetUrl }
      : generic;
  }

  async resetPassword(input: ResetPasswordInput) {
    const tokenHash = this.hashToken(input.token);
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      throw new BadRequestException('Invalid or expired reset token');
    }
    const passwordHash = await bcrypt.hash(input.password, 10);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: row.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: row.id },
        data: { usedAt: new Date() },
      }),
    ]);
    await this.audit.write({
      agencyId: row.agencyId,
      actorUserId: row.userId,
      action: 'auth.password_reset_completed',
      entity: 'user',
      entityId: row.userId,
    });
    return { ok: true };
  }

  async changePassword(
    userId: string,
    agencyId: string,
    input: ChangePasswordInput,
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, agencyId },
    });
    if (!user) throw new UnauthorizedException();
    const ok = await bcrypt.compare(input.currentPassword, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    const passwordHash = await bcrypt.hash(input.newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    await this.audit.write({
      agencyId,
      actorUserId: userId,
      action: 'auth.password_changed',
      entity: 'user',
      entityId: userId,
    });
    return { ok: true };
  }

  private hashToken(raw: string) {
    return createHash('sha256').update(raw).digest('hex');
  }

  private signUser(
    sub: string,
    email: string,
    agencyId: string,
    role: JwtPayload['role'],
  ) {
    const payload: JwtPayload = { sub, email, agencyId, role };
    return this.jwt.signAsync(payload);
  }
}
