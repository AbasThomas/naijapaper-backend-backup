import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProgressService {
  constructor(private prisma: PrismaService) {}

  async getHeatmap(userId: string, subjectId?: string) {
    const where: any = { userId };
    if (subjectId) {
      where.topic = { subjectId };
    }

    const progress = await this.prisma.userProgress.findMany({
      where,
      include: { topic: { include: { subject: true } } },
    });

    // Group by subject → topic grid
    const heatmap: Record<string, any[]> = {};
    for (const p of progress) {
      const subjectName = p.topic.subject.name;
      if (!heatmap[subjectName]) heatmap[subjectName] = [];
      heatmap[subjectName].push({
        topicId: p.topicId,
        topicName: p.topic.name,
        accuracyPct: p.accuracyPct,
        attemptsCount: p.attemptsCount,
        lastAttemptedAt: p.lastAttemptedAt,
        level: p.accuracyPct >= 70 ? 'green' : p.accuracyPct >= 40 ? 'amber' : 'red',
      });
    }

    return heatmap;
  }

  async getSummary(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { xpTotal: true, streakCurrent: true, streakLongest: true },
    });

    const totalAnswered = await this.prisma.examAnswer.count({
      where: { session: { userId } },
    });

    const correctAnswered = await this.prisma.examAnswer.count({
      where: { session: { userId }, isCorrect: true },
    });

    const accuracy = totalAnswered > 0 ? (correctAnswered / totalAnswered) * 100 : 0;

    const mockCount = await this.prisma.examSession.count({
      where: { userId, status: 'SUBMITTED' },
    });

    const avgScore = await this.prisma.examSession.aggregate({
      where: { userId, status: 'SUBMITTED' },
      _avg: { score: true },
    });

    return {
      xpTotal: user?.xpTotal || 0,
      streakCurrent: user?.streakCurrent || 0,
      streakLongest: user?.streakLongest || 0,
      totalQuestionsAnswered: totalAnswered,
      overallAccuracy: parseFloat(accuracy.toFixed(1)),
      totalMocks: mockCount,
      averageMockScore: parseFloat((avgScore._avg.score || 0).toFixed(1)),
    };
  }

  async getStats(userId: string) {
    return this.getSummary(userId);
  }
}
