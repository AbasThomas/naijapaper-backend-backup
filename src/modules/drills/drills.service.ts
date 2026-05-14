import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { GamificationService } from '../gamification/gamification.service';

@Injectable()
export class DrillsService {
  constructor(
    private prisma: PrismaService,
    private gamification: GamificationService,
  ) {}

  async getTodayDrill(userId: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Check if drill already exists
    let drill = await this.prisma.dailyDrill.findUnique({
      where: { userId_date: { userId, date: today } },
    });

    if (!drill) {
      // Generate new drill
      const weakTopics = await this.prisma.userProgress.findMany({
        where: { userId, accuracyPct: { lt: 70 } },
        orderBy: { accuracyPct: 'asc' },
        take: 3,
      });

      const topicIds = weakTopics.map((t) => t.topicId);
      const userSubjects = await this.prisma.userSubject.findMany({ where: { userId } });
      const subjectIds = userSubjects.map((s) => s.subjectId);

      const where: any = { isActive: true };
      if (topicIds.length > 0) {
        where.topicId = { in: topicIds };
      } else if (subjectIds.length > 0) {
        where.subjectId = { in: subjectIds };
      }

      const questions = await this.prisma.question.findMany({
        where,
        take: 5,
        orderBy: [{ year: 'desc' }],
        include: { topic: true, subject: true },
      });

      drill = await this.prisma.dailyDrill.create({
        data: {
          userId,
          date: today,
          questions: questions.map((q) => ({
            id: q.id,
            questionText: q.questionText,
            optionA: q.optionA,
            optionB: q.optionB,
            optionC: q.optionC,
            optionD: q.optionD,
            subjectName: q.subject?.name,
            topicName: q.topic?.name,
          })),
        },
      });
    }

    return drill;
  }

  async completeDrill(userId: string, answers: Record<string, string>) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const drill = await this.prisma.dailyDrill.findUnique({
      where: { userId_date: { userId, date: today } },
    });

    if (!drill || drill.isCompleted) {
      return { message: 'Drill already completed or not found' };
    }

    const questions = drill.questions as any[];
    const questionIds = questions.map((q) => q.id);
    const dbQuestions = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: { id: true, correctAnswer: true },
    });

    const answerMap = new Map(dbQuestions.map((q) => [q.id, q.correctAnswer]));
    let correct = 0;
    for (const q of questions) {
      if (answers[q.id] === answerMap.get(q.id)) correct++;
    }

    const score = correct;
    const xpEarned = correct * 10;

    await this.prisma.dailyDrill.update({
      where: { id: drill.id },
      data: { isCompleted: true, score, completedAt: new Date() },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastActiveAt: new Date() },
    });

    // Update streak, XP, and check achievements via gamification service
    const streakResult = await this.gamification.updateStreak(userId);
    await this.gamification.addXp(userId, xpEarned);
    await this.gamification.checkQuestionAchievements(userId);

    // First drill achievement
    const drillCount = await this.prisma.dailyDrill.count({ where: { userId, isCompleted: true } });
    if (drillCount === 1) await this.gamification.unlockAchievement(userId, 'first_drill');

    return {
      correct,
      total: questions.length,
      xpEarned,
      score,
      streakCurrent: streakResult.streakCurrent,
      streakLongest: streakResult.streakLongest,
    };
  }
}
