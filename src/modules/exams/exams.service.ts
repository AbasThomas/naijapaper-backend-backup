import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { GamificationService } from '../gamification/gamification.service';

@Injectable()
export class ExamsService {
  constructor(
    private prisma: PrismaService,
    private gamification: GamificationService,
    @InjectQueue('ai-proctor') private proctorQueue: Queue,
    @InjectQueue('study-plan') private studyPlanQueue: Queue,
  ) {}

  async createExam(userId: string, dto: {
    examType: string;
    subjects: string[];
    questionCount: number;
    timed: boolean;
    aiProctor: boolean;
    yearFrom?: number;
    yearTo?: number;
  }) {
    const { examType, subjects, questionCount, timed, aiProctor, yearFrom, yearTo } = dto;

    // Get user's weak topics for weighted selection
    const weakTopics = await this.prisma.userProgress.findMany({
      where: { userId, accuracyPct: { lt: 60 } },
      select: { topicId: true },
      take: 10,
    });
    const weakTopicIds = weakTopics.map((t) => t.topicId);

    // Build question filter
    const where: any = {
      isActive: true,
      ...(subjects.length > 0 && { subjectId: { in: subjects } }),
      ...(yearFrom && { year: { gte: yearFrom } }),
      ...(yearTo && { year: { lte: yearTo } }),
    };

    const totalAvailable = await this.prisma.question.count({ where });
    const take = Math.min(questionCount, totalAvailable);

    // Weighted selection: 60% from weak topics, 40% random
    let questions = [];
    if (weakTopicIds.length > 0) {
      const weakCount = Math.floor(take * 0.6);
      const randomCount = take - weakCount;

      const weakQuestions = await this.prisma.question.findMany({
        where: { ...where, topicId: { in: weakTopicIds } },
        take: weakCount,
        orderBy: { year: 'desc' },
      });

      const randomQuestions = await this.prisma.question.findMany({
        where: { ...where, topicId: { notIn: weakTopicIds } },
        take: randomCount,
        orderBy: [{ year: 'desc' }],
      });

      questions = [...weakQuestions, ...randomQuestions];
    } else {
      questions = await this.prisma.question.findMany({ where, take });
    }

    // Shuffle questions
    questions = questions.sort(() => Math.random() - 0.5);

    const session = await this.prisma.examSession.create({
      data: {
        userId,
        examType: examType as any,
        examConfigJson: dto,
        questionsJson: questions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          optionA: q.optionA,
          optionB: q.optionB,
          optionC: q.optionC,
          optionD: q.optionD,
          subjectId: q.subjectId,
          topicId: q.topicId,
        })),
        totalQuestions: questions.length,
        aiProctorOn: aiProctor,
      },
    });

    return { sessionId: session.id, questions: session.questionsJson, totalQuestions: questions.length };
  }

  async submitExam(userId: string, sessionId: string, answers: Record<string, string>) {
    const session = await this.prisma.examSession.findFirst({
      where: { id: sessionId, userId, status: 'IN_PROGRESS' },
    });
    if (!session) throw new NotFoundException('Exam session not found');

    const questions = session.questionsJson as any[];
    const questionIds = questions.map((q) => q.id);

    // Fetch correct answers
    const dbQuestions = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: { id: true, correctAnswer: true, topicId: true, subjectId: true },
    });

    const answerMap = new Map(dbQuestions.map((q) => [q.id, q]));

    let correct = 0;
    const examAnswers = [];
    const topicPerformance: Record<string, { correct: number; total: number }> = {};

    for (const q of questions) {
      const selected = answers[q.id];
      const dbQ = answerMap.get(q.id);
      const isCorrect = selected === dbQ?.correctAnswer;
      if (isCorrect) correct++;

      if (dbQ?.topicId) {
        if (!topicPerformance[dbQ.topicId]) topicPerformance[dbQ.topicId] = { correct: 0, total: 0 };
        topicPerformance[dbQ.topicId].total++;
        if (isCorrect) topicPerformance[dbQ.topicId].correct++;
      }

      examAnswers.push({
        sessionId,
        questionId: q.id,
        selectedAnswer: selected || null,
        isCorrect,
      });
    }

    const score = questions.length > 0 ? (correct / questions.length) * 100 : 0;
    const xpEarned = Math.floor(score / 100 * 50) + 10;

    // Estimate percentile (simplified)
    const betterThan = await this.prisma.examSession.count({
      where: { examType: session.examType, status: 'SUBMITTED', score: { lt: score } },
    });
    const total = await this.prisma.examSession.count({
      where: { examType: session.examType, status: 'SUBMITTED' },
    });
    const percentile = total > 0 ? (betterThan / total) * 100 : 50;

    // Save everything — Prisma v7 pg adapter uses sequential writes, not interactive tx
    await this.prisma.examAnswer.createMany({ data: examAnswers });
    await this.prisma.examSession.update({
      where: { id: sessionId },
      data: { status: 'SUBMITTED', submittedAt: new Date(), score, percentile, correctCount: correct },
    });

    // Update user progress per topic
    for (const [topicId, perf] of Object.entries(topicPerformance)) {
      const accuracy = (perf.correct / perf.total) * 100;
      await this.prisma.userProgress.upsert({
        where: { userId_topicId: { userId, topicId } },
        create: { userId, topicId, accuracyPct: accuracy, attemptsCount: perf.total, correctCount: perf.correct },
        update: {
          accuracyPct: accuracy,
          attemptsCount: { increment: perf.total },
          correctCount: { increment: perf.correct },
          lastAttemptedAt: new Date(),
        },
      });
    }

    // Queue AI proctor analysis
    if (session.aiProctorOn) {
      await this.proctorQueue.add('analyze', { sessionId, userId });
    }

    // Queue study plan update
    await this.studyPlanQueue.add('update', { userId });

    // Gamification: XP, streak, achievements (single source of truth)
    const streakResult = await this.gamification.updateStreak(userId);
    await this.gamification.addXp(userId, xpEarned);
    await this.gamification.checkMockAchievements(userId);
    await this.gamification.checkScoreAchievements(userId, score);
    await this.gamification.checkQuestionAchievements(userId);

    return {
      sessionId,
      score: parseFloat(score.toFixed(2)),
      correct,
      total: questions.length,
      percentile: parseFloat(percentile.toFixed(1)),
      xpEarned,
      streakCurrent: streakResult.streakCurrent,
      streakLongest: streakResult.streakLongest,
    };
  }

  async getResults(sessionId: string) {
    return this.prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        examAnswers: {
          include: { question: { include: { topic: true, subject: true } } },
        },
      },
    });
  }

  async getReview(sessionId: string) {
    const answers = await this.prisma.examAnswer.findMany({
      where: { sessionId },
      include: {
        question: {
          include: {
            topic: true,
            subject: true,
            aiExplanationCache: true,
          },
        },
      },
    });
    return answers;
  }

  async getRecent(userId: string) {
    return this.prisma.examSession.findMany({
      where: { userId, status: 'SUBMITTED' },
      orderBy: { submittedAt: 'desc' },
      take: 10,
    });
  }

  async getSession(userId: string, sessionId: string) {
    const session = await this.prisma.examSession.findFirst({
      where: { id: sessionId, userId },
    });
    if (!session) throw new NotFoundException('Exam session not found');
    return session;
  }
}
