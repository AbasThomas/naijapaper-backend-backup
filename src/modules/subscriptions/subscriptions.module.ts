import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';

// Subscriptions logic lives in PaymentsModule/PaymentsService
// This module re-exports it for clarity in imports
@Module({
  imports: [PaymentsModule],
  exports: [PaymentsModule],
})
export class SubscriptionsModule {}
