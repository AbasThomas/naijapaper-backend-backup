import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { R2UploadService } from '../../common/services/r2-upload.service';

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private r2: R2UploadService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        subscription: true,
        subjects: { include: { subject: true } },
        _count: { select: { examSessions: true, achievements: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const aiQuota = await this.getAiQuota(userId, user.subscriptionStatus);
    return { ...user, aiQuota };
  }

  async updateMe(userId: string, dto: UpdateUserDto) {
    return this.prisma.user.update({ where: { id: userId }, data: dto });
  }

  async updateFcmToken(userId: string, fcmToken: string) {
    return this.prisma.user.update({ where: { id: userId }, data: { fcmToken } });
  }

  async setSubjects(userId: string, subjectIds: string[]) {
    await this.prisma.userSubject.deleteMany({ where: { userId } });
    const data = subjectIds.map((subjectId) => ({ userId, subjectId }));
    return this.prisma.userSubject.createMany({ data });
  }

  async getAiQuota(userId: string, subscriptionStatus: string) {
    const isPremium = subscriptionStatus !== 'FREE';
    const limit = isPremium ? 999999 : parseInt(process.env.FREE_AI_QUERIES_PER_DAY || '5');

    // Count today's AI messages
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const used = await this.prisma.aiMessage.count({
      where: {
        chat: { userId },
        role: 'USER',
        createdAt: { gte: today },
      },
    });

    return { used, limit, remaining: Math.max(0, limit - used) };
  }

  async uploadAvatar(userId: string, avatarUrl: string) {
    return this.prisma.user.update({ where: { id: userId }, data: { avatarUrl } });
  }

  async getAvatarPresignedUrl(userId: string, mimeType: string) {
    const { uploadUrl, publicUrl } = await this.r2.getPresignedUploadUrl('avatars', mimeType);
    return { uploadUrl, publicUrl };
  }

  async deleteMe(userId: string) {
    await this.prisma.user.delete({ where: { id: userId } });
    return { message: 'Account deleted successfully' };
  }
}
