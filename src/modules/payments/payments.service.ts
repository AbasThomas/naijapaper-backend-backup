import {
  Injectable,
  BadRequestException,
  Logger,
  RawBodyRequest,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import axios from 'axios';
import * as crypto from 'crypto';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private notifications: NotificationsService,
  ) {}

  async initiatePayment(userId: string, planId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('User not found');

    const plans = await this.getPlans();
    const plan = plans.find((p) => p.id === planId);
    if (!plan) throw new BadRequestException('Invalid plan');

    const reference = `NP-${userId.slice(0, 8)}-${Date.now()}`;

    const response = await axios.post(
      `${this.config.get('PAYSTACK_BASE_URL')}/transaction/initialize`,
      {
        email: user.email || `${user.phone}@naijapaper.com`,
        amount: plan.amount * 100, // Paystack uses kobo
        reference,
        metadata: { userId, planId, planName: plan.name },
        callback_url: `${this.config.get('APP_URL')}/payment/callback`,
      },
      {
        headers: {
          Authorization: `Bearer ${this.config.get('PAYSTACK_SECRET_KEY')}`,
        },
      },
    );

    // Record transaction
    await this.prisma.paymentTransaction.create({
      data: { userId, reference, amount: plan.amount, status: 'pending' },
    });

    return {
      authorizationUrl: response.data.data.authorization_url,
      reference,
      amount: plan.amount,
    };
  }

  async handleWebhook(rawBody: Buffer, signature: string) {
    // Verify Paystack signature
    const hash = crypto
      .createHmac('sha512', this.config.get('PAYSTACK_WEBHOOK_SECRET'))
      .update(rawBody)
      .digest('hex');

    if (hash !== signature) {
      this.logger.warn('Invalid Paystack webhook signature');
      throw new BadRequestException('Invalid signature');
    }

    const event = JSON.parse(rawBody.toString());
    this.logger.log(`Paystack webhook: ${event.event}`);

    if (event.event === 'charge.success') {
      await this.activateSubscription(event.data);
    }

    return { received: true };
  }

  private async activateSubscription(data: any) {
    const { reference, metadata } = data;
    const { userId, planId } = metadata;

    // Update transaction
    await this.prisma.paymentTransaction.update({
      where: { reference },
      data: { status: 'success', paystackData: data },
    });

    const planDurations: Record<string, number> = {
      monthly: 30,
      '3month': 90,
      annual: 365,
      family: 365,
    };

    const daysToAdd = planDurations[planId] || 30;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + daysToAdd);

    const planMap: Record<string, any> = {
      monthly: 'MONTHLY',
      '3month': 'THREE_MONTH',
      annual: 'ANNUAL',
      family: 'FAMILY',
    };

    await this.prisma.subscription.upsert({
      where: { userId },
      create: { userId, plan: planMap[planId] || 'MONTHLY', status: 'ACTIVE', expiresAt },
      update: { plan: planMap[planId] || 'MONTHLY', status: 'ACTIVE', expiresAt },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: { subscriptionStatus: 'ACTIVE' },
    });

    // Send push notification
    await this.notifications.sendToUser(userId, {
      title: '🎉 Premium Activated!',
      body: 'You now have full access to NaijaPaper Premium. Go pass that exam!',
      type: 'SUBSCRIPTION',
    });

    this.logger.log(`Subscription activated for user ${userId}`);
  }

  async getPlans() {
    return [
      {
        id: 'monthly',
        name: 'Monthly',
        amount: 2000,
        currency: 'NGN',
        duration: 30,
        description: 'All subjects, unlimited AI, full mocks',
        popular: false,
      },
      {
        id: '3month',
        name: '3 Months',
        amount: 5000,
        currency: 'NGN',
        duration: 90,
        description: 'Save 17% — perfect for exam season',
        popular: true,
      },
      {
        id: 'annual',
        name: 'Annual',
        amount: 15000,
        currency: 'NGN',
        duration: 365,
        description: 'Best value — save 38% + priority support',
        popular: false,
        bestValue: true,
      },
      {
        id: 'family',
        name: 'Family',
        amount: 25000,
        currency: 'NGN',
        duration: 365,
        description: '4 student accounts + 2 parent dashboards',
        popular: false,
      },
    ];
  }

  async getSubscription(userId: string) {
    return this.prisma.subscription.findUnique({ where: { userId } });
  }
}
