import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ChangePasswordSchema,
  ForgotPasswordSchema,
  LoginSchema,
  ResetPasswordSchema,
  SignupSchema,
  JwtPayload,
} from '@agencyflow/shared';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { CurrentUser } from './current-user.decorator';
import { parseBody } from '../common/zod';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  signup(@Body() body: unknown) {
    const input = parseBody(SignupSchema, body);
    return this.auth.signup(input);
  }

  @Post('login')
  login(@Body() body: unknown) {
    const input = parseBody(LoginSchema, body);
    return this.auth.login(input);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload) {
    return this.auth.me(user.sub, user.agencyId);
  }

  @Post('forgot-password')
  forgotPassword(@Body() body: unknown) {
    const input = parseBody(ForgotPasswordSchema, body);
    return this.auth.forgotPassword(input);
  }

  @Post('reset-password')
  resetPassword(@Body() body: unknown) {
    const input = parseBody(ResetPasswordSchema, body);
    return this.auth.resetPassword(input);
  }

  @Patch('me/password')
  @UseGuards(JwtAuthGuard)
  changePassword(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const input = parseBody(ChangePasswordSchema, body);
    return this.auth.changePassword(user.sub, user.agencyId, input);
  }
}
