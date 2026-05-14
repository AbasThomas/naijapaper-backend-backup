import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AiQuotaGuard implements CanActivate {
  private readonly logger = new Logger(AiQuotaGuard.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    // Get user's subscription
    const subscription = await this.prisma.subscription.findFirst({
      where: {
        userId: user.id,
        status: 'ACTIVE',
      },
      orderBy: { createdAt: 'desc' },
    });

    // Determine daily quota based on subscription
    const isPremium = subscription?.plan !== 'FREE';
    const dailyLimit = isPremium
      ? this.config.get('PREMIUM_AI_QUERIES_PER_DAY', 999999)
      : this.config.get('FREE_AI_QUERIES_PER_DAY', 5);

    // Get today's usage
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const usageCount = await this.prisma.aiMessage.count({
      where: {
        chat: { userId: user.id },
        role: 'USER',
        createdAt: { gte: today },
      },
    });

    // Check if quota exceeded
    if (usageCount >= dailyLimit) {
      this.logger.warn(`User ${user.id} exceeded AI quota: ${usageCount}/${dailyLimit}`);
      throw new ForbiddenException({
        message: isPremium
          ? 'Daily AI query limit reached. Please try again tomorrow.'
          : 'Free tier AI query limit reached. Upgrade to Premium for unlimited queries.',
        code: 'AI_QUOTA_EXCEEDED',
        currentUsage: usageCount,
        dailyLimit,
        isPremium,
      });
    }

    // Log usage
    this.logger.log(`User ${user.id} AI usage: ${usageCount + 1}/${dailyLimit}`);

    return true;
  }
}
