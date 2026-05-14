import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getSummary(userId: string) {
    const [user, recentMock, weakTopics, drillToday, upcomingEvent] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          xpTotal: true,
          streakCurrent: true,
          streakLongest: true,
          examTarget: true,
          examDate: true,
          subscriptionStatus: true,
          languagePref: true,
        },
      }),
      this.prisma.examSession.findFirst({
        where: { userId, status: 'SUBMITTED' },
        orderBy: { submittedAt: 'desc' },
        select: { score: true, submittedAt: true, examType: true, percentile: true },
      }),
      this.prisma.userProgress.findMany({
        where: { userId, accuracyPct: { lt: 40 } },
        include: { topic: { include: { subject: { select: { name: true } } } } },
        orderBy: { accuracyPct: 'asc' },
        take: 3,
      }),
      this.prisma.dailyDrill.findFirst({
        where: { userId, date: this.todayDate() },
        select: { isCompleted: true, questions: true },
      }),
      this.prisma.trackerEvent.findFirst({
        where: { isActive: true, deadline: { gte: new Date() } },
        orderBy: { deadline: 'asc' },
        select: { id: true, title: true, type: true, deadline: true, examDay: true },
      }),
    ]);

    const daysUntilExam = user?.examDate
      ? Math.ceil((user.examDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      : null;

    const drillQuestions = (drillToday?.questions as any[]) || [];

    return {
      user,
      daysUntilExam,
      streak: {
        current: user?.streakCurrent || 0,
        longest: user?.streakLongest || 0,
      },
      drill: {
        available: drillQuestions.length > 0,
        completed: drillToday?.isCompleted || false,
        questionCount: drillQuestions.length,
        topicPreview: drillQuestions[0]?.topicName || null,
      },
      recentMock,
      weakTopics: weakTopics.map((p) => ({
        topicId: p.topicId,
        topicName: p.topic.name,
        subjectName: p.topic.subject.name,
        accuracyPct: p.accuracyPct,
      })),
      upcomingDeadline: upcomingEvent,
    };
  }

  async getUpcoming() {
    const now = new Date();
    const events = await this.prisma.trackerEvent.findMany({
      where: { isActive: true, deadline: { gte: now } },
      orderBy: { deadline: 'asc' },
      take: 5,
    });
    return events;
  }

  private todayDate(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }
}
