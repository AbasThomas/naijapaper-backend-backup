import {
  Controller, Get, Post, Body, UseGuards, Req, Headers, RawBodyRequest,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiHeader } from '@nestjs/swagger';
import { Request } from 'express';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Payments')
@Controller('subscriptions')
export class PaymentsController {
  constructor(private paymentsService: PaymentsService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('plans')
  @ApiOperation({ summary: 'Get all subscription plans with pricing — Monthly ₦2,000 | 3-Month ₦5,000 | Annual ₦15,000 | Family ₦25,000' })
  getPlans() {
    return this.paymentsService.getPlans();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('initiate')
  @ApiOperation({ summary: 'Initiate Paystack payment — returns authorization_url to open in Flutter WebView' })
  @ApiBody({ schema: { example: { planId: 'monthly' }, description: 'planId: monthly | 3month | annual | family' } })
  initiatePayment(
    @CurrentUser('id') userId: string,
    @Body('planId') planId: string,
  ) {
    return this.paymentsService.initiatePayment(userId, planId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiOperation({ summary: "Get current user's subscription details — plan, status, expiry date" })
  getSubscription(@CurrentUser('id') userId: string) {
    return this.paymentsService.getSubscription(userId);
  }
}

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private paymentsService: PaymentsService) {}

  @Public()
  @Post('paystack')
  @ApiOperation({ summary: 'Paystack webhook — verifies HMAC-SHA512 signature, activates subscription on charge.success' })
  @ApiHeader({ name: 'x-paystack-signature', description: 'HMAC-SHA512 signature from Paystack' })
  handlePaystack(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature: string,
  ) {
    return this.paymentsService.handleWebhook(req.rawBody, signature);
  }
}
