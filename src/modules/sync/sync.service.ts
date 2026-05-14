import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SyncService {
  constructor(private prisma: PrismaService) {}

  async processBatch(userId: string, records: Array<{ action: string; payload: any; clientId: string }>) {
    const syncedIds: string[] = [];

    for (const record of records) {
      try {
        await this.processRecord(userId, record);
        syncedIds.push(record.clientId);
      } catch (e) {
        // Log error but continue processing other records
        console.error(`Sync error for ${record.action}:`, e.message);
      }
    }

    const progress = await this.getServerProgress(userId);
    return { syncedIds, serverProgress: progress };
  }

  private async processRecord(userId: string, record: { action: string; payload: any }) {
    switch (record.action) {
      case 'ANSWER': {
        const { sessionId, questionId, selectedAnswer, isCorrect, timeTakenS } = record.payload;
        await this.prisma.examAnswer.upsert({
          where: { id: `${sessionId}-${questionId}` },
          create: { sessionId, questionId, selectedAnswer, isCorrect, timeTakenS },
          update: { selectedAnswer, isCorrect },
        }).catch(() => {}); // Ignore duplicates
        break;
      }
      case 'PROGRESS': {
        const { topicId, accuracyPct, attemptsCount, correctCount } = record.payload;
        await this.prisma.userProgress.upsert({
          where: { userId_topicId: { userId, topicId } },
          create: { userId, topicId, accuracyPct, attemptsCount, correctCount, lastAttemptedAt: new Date() },
          update: {
            accuracyPct,
            attemptsCount: { increment: attemptsCount || 1 },
            correctCount: { increment: correctCount || 0 },
            lastAttemptedAt: new Date(),
          },
        }).catch(() => {});
        break;
      }
      case 'DRILL_COMPLETE': {
        const { drillId, score } = record.payload;
        await this.prisma.dailyDrill.update({
          where: { id: drillId },
          data: { isCompleted: true, score, completedAt: new Date() },
        }).catch(() => {});
        break;
      }
      case 'FLASHCARD_REVIEW': {
        const { cardId, rating } = record.payload;
        const ratingMap: Record<string, number> = { again: 0, hard: 1, good: 3, easy: 5 };
        const q = ratingMap[rating] ?? 3;
        const card = await this.prisma.flashcardCard.findUnique({ where: { id: cardId } });
        if (card) {
          let { easeFactor, intervalDays, repetitions } = card;
          if (q < 3) {
            repetitions = 0;
            intervalDays = 1;
          } else {
            if (repetitions === 0) intervalDays = 1;
            else if (repetitions === 1) intervalDays = 6;
            else intervalDays = Math.round(intervalDays * easeFactor);
            repetitions += 1;
            easeFactor = Math.max(1.3, easeFactor + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
          }
          const dueDate = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000);
          await this.prisma.flashcardCard.update({
            where: { id: cardId },
            data: { easeFactor, intervalDays, repetitions, dueDate },
          }).catch(() => {});
        }
        break;
      }
    }
  }

  private async getServerProgress(userId: string) {
    const [streakData, xpData] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { streakCurrent: true, xpTotal: true },
      }),
      this.prisma.userProgress.findMany({
        where: { userId },
        select: { topicId: true, accuracyPct: true, attemptsCount: true },
      }),
    ]);

    return { streak: streakData?.streakCurrent, xp: streakData?.xpTotal, topicProgress: xpData };
  }
}
