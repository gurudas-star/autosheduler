import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BillingService {
  private readonly stripe: Stripe | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = key ? new Stripe(key) : null;
  }

  async getPlan(agencyId: string) {
    const agency = await this.prisma.agency.findUniqueOrThrow({
      where: { id: agencyId },
    });
    return {
      plan: agency.plan,
      stripeCustomerId: agency.stripeCustomerId,
      stripeSubscriptionId: agency.stripeSubscriptionId,
      billingConfigured: Boolean(this.stripe),
    };
  }

  async createCheckoutSession(agencyId: string, priceKey: 'starter' | 'pro') {
    if (!this.stripe) {
      return {
        url: null,
        message: 'Stripe not configured. Set STRIPE_SECRET_KEY to enable billing.',
      };
    }
    const agency = await this.prisma.agency.findUniqueOrThrow({
      where: { id: agencyId },
    });
    let customerId = agency.stripeCustomerId;
    if (!customerId) {
      const customer = await this.stripe.customers.create({
        name: agency.name,
        metadata: { agencyId: agency.id },
      });
      customerId = customer.id;
      await this.prisma.agency.update({
        where: { id: agencyId },
        data: { stripeCustomerId: customerId },
      });
    }
    const price =
      priceKey === 'pro'
        ? this.config.get<string>('STRIPE_PRICE_PRO')
        : this.config.get<string>('STRIPE_PRICE_STARTER');
    if (!price) {
      return { url: null, message: 'Stripe price ID missing' };
    }
    const session = await this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price, quantity: 1 }],
      success_url: `${process.env.WEB_URL}/settings/billing?success=1`,
      cancel_url: `${process.env.WEB_URL}/settings/billing?canceled=1`,
      metadata: { agencyId },
    });
    return { url: session.url };
  }

  async handleWebhook(rawBody: Buffer, signature: string) {
    if (!this.stripe) return { received: false };
    const secret = this.config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET');
    const event = this.stripe.webhooks.constructEvent(rawBody, signature, secret);
    if (
      event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.created'
    ) {
      const sub = event.data.object as Stripe.Subscription;
      const agencyId = sub.metadata?.agencyId;
      if (agencyId) {
        await this.prisma.agency.update({
          where: { id: agencyId },
          data: {
            stripeSubscriptionId: sub.id,
            plan: sub.status === 'active' ? 'pro' : 'starter',
          },
        });
      }
    }
    return { received: true };
  }
}
