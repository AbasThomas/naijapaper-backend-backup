import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PREMIUM_KEY } from '../decorators/premium.decorator';

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiresPremium = this.reflector.getAllAndOverride<boolean>(PREMIUM_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiresPremium) return true;

    const { user } = context.switchToHttp().getRequest();
    const freeUser = user?.subscriptionStatus === 'FREE';
    if (freeUser) {
      throw new ForbiddenException('This feature requires a Premium subscription');
    }
    return true;
  }
}
