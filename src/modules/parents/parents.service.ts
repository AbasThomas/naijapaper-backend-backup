import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class ParentsService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private config: ConfigService,
  ) {}

  async generateInvite(studentId: string) {
    const pin = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await this.prisma.parentLink.upsert({
      where: { pin },
      create: { pin, studentId, expiresAt },
      update: { studentId, expiresAt },
    });

    const shareLink = `${this.config.get('APP_URL')}/parent/join?pin=${pin}`;
    return { pin, shareLink, expiresAt };
  }

  async joinAsParent(pin: string, parentName?: string) {
    const link = await this.prisma.parentLink.findUnique({ where: { pin } });

    if (!link) throw new NotFoundException('Invalid PIN');
    if (link.expiresAt && link.expiresAt < new Date()) {
      throw new UnauthorizedException('PIN has expired');
    }

    await this.prisma.parentLink.update({
      where: { pin },
      data: { linkedAt: new Date(), parentName },
    });

    // Issue a limited parent JWT
    const token = this.jwtService.sign(
      { sub: link.studentId, role: 'PARENT', studentId: link.studentId },
      {
        secret: this.config.get('JWT_ACCESS_SECRET'),
        expiresIn: '90d',
      },
    );

    return { token, studentId: link.studentId };
  }

  async getStudentSummary(studentId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        name: true,
        examTarget: true,
        examDate: true,
        streakCurrent: true,
        xpTotal: true,
      },
    });
    if (!user) throw new NotFoundException('Student not found');

    const recentMocks = await this.prisma.examSession.findMany({
      where: { userId: studentId, status: 'SUBMITTED' },
      orderBy: { submittedAt: 'desc' },
      take: 5,
      select: { score: true, submittedAt: true, examType: true },
    });

    const avgScore = recentMocks.length
      ? recentMocks.reduce((sum, m) => sum + (m.score || 0), 0) / recentMocks.length
      : 0;

    const weakestTopic = await this.prisma.userProgress.findFirst({
      where: { userId: studentId },
      orderBy: { accuracyPct: 'asc' },
      include: { topic: { select: { name: true } } },
    });

    const daysUntilExam = user.examDate
      ? Math.ceil((user.examDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      : null;

    return {
      student: user,
      daysUntilExam,
      streakCurrent: user.streakCurrent,
      weeklyMockAverage: parseFloat(avgScore.toFixed(1)),
      weakestTopic: weakestTopic?.topic?.name || 'N/A',
      recentMocks,
    };
  }

  async getStudentHeatmap(studentId: string) {
    const progress = await this.prisma.userProgress.findMany({
      where: { userId: studentId },
      include: { topic: { include: { subject: true } } },
    });

    const heatmap: Record<string, any[]> = {};
    for (const p of progress) {
      const subjectName = p.topic.subject.name;
      if (!heatmap[subjectName]) heatmap[subjectName] = [];
      heatmap[subjectName].push({
        topicName: p.topic.name,
        accuracyPct: p.accuracyPct,
        level: p.accuracyPct >= 70 ? 'green' : p.accuracyPct >= 40 ? 'amber' : 'red',
      });
    }

    return heatmap;
  }

  async getStudentActivity(studentId: string, days = 7) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const sessions = await this.prisma.examSession.findMany({
      where: { userId: studentId, createdAt: { gte: since } },
      select: { createdAt: true, score: true, totalQuestions: true, status: true },
      orderBy: { createdAt: 'desc' },
    });

    const drills = await this.prisma.dailyDrill.findMany({
      where: { userId: studentId, createdAt: { gte: since }, isCompleted: true },
      select: { createdAt: true, score: true },
    });

    return {
      sessions,
      drills,
      totalDaysActive: new Set([
        ...sessions.map((s) => s.createdAt.toDateString()),
        ...drills.map((d) => d.createdAt.toDateString()),
      ]).size,
    };
  }

  async updateParentFcm(pin: string, fcmToken: string) {
    return this.prisma.parentLink.update({ where: { pin }, data: { parentFcmToken: fcmToken } });
  }
}
