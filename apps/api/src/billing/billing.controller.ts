import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtPayload } from '@agencyflow/shared';
import { BillingService } from './billing.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';

@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('plan')
  @UseGuards(JwtAuthGuard)
  plan(@CurrentUser() user: JwtPayload) {
    return this.billing.getPlan(user.agencyId);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('owner')
  checkout(
    @CurrentUser() user: JwtPayload,
    @Body() body: { priceKey: 'starter' | 'pro' },
  ) {
    return this.billing.createCheckoutSession(user.agencyId, body.priceKey);
  }

  @Post('webhook')
  webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('stripe-signature') signature: string,
  ) {
    const raw = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    return this.billing.handleWebhook(raw, signature ?? '');
  }
}
