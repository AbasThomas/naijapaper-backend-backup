import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody } from '@nestjs/swagger';
import { ReferralsService } from './referrals.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Referrals')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('referrals')
export class ReferralsController {
  constructor(private referralsService: ReferralsService) {}

  @Post('apply')
  @ApiOperation({ summary: "Apply a friend's referral code — both parties receive 100 XP bonus. Cannot use own code." })
  @ApiBody({ schema: { example: { referralCode: 'ABC12345' } } })
  applyReferral(
    @CurrentUser('id') userId: string,
    @Body('referralCode') referralCode: string,
  ) {
    return this.referralsService.applyReferral(userId, referralCode);
  }
}
