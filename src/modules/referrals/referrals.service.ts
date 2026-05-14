import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const REFERRAL_BONUS_AI_QUERIES = 10; // bonus AI queries per referral

@Injectable()
export class ReferralsService {
  constructor(private prisma: PrismaService) {}

  async applyReferral(receiverId: string, referralCode: string) {
    // Find sender by referral code
    const sender = await this.prisma.user.findUnique({ where: { referralCode } });
    if (!sender) throw new NotFoundException('Invalid referral code');
    if (sender.id === receiverId) throw new BadRequestException('Cannot use your own referral code');

    // Check if receiver already used a referral
    const existing = await this.prisma.referral.findUnique({ where: { receiverId } });
    if (existing) throw new BadRequestException('You have already used a referral code');

    // Create referral record
    const referral = await this.prisma.referral.create({
      data: { senderId: sender.id, receiverId, creditGiven: true },
    });

    // Award both parties XP
    await this.prisma.user.update({
      where: { id: sender.id },
      data: { xpTotal: { increment: 100 } },
    });
    await this.prisma.user.update({
      where: { id: receiverId },
      data: { xpTotal: { increment: 100 } },
    });

    return {
      message: 'Referral applied! Both you and your friend have received bonus XP and AI queries.',
      referral,
    };
  }
}
