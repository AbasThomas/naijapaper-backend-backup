import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class FlashcardsService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
  ) {}

  async getDecks(userId: string) {
    return this.prisma.flashcardDeck.findMany({
      where: { userId },
      include: { _count: { select: { cards: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getDueToday(userId: string) {
    const now = new Date();
    const cards = await this.prisma.flashcardCard.findMany({
      where: { deck: { userId }, dueDate: { lte: now } },
      include: { deck: { select: { name: true } }, question: { select: { questionText: true, correctAnswer: true } } },
      take: 50,
    });
    return { dueCount: cards.length, cards };
  }

  async createDeck(userId: string, dto: { name: string; subjectId?: string }) {
    return this.prisma.flashcardDeck.create({ data: { ...dto, userId } });
  }

  async reviewCard(cardId: string, rating: 'again' | 'hard' | 'good' | 'easy') {
    const card = await this.prisma.flashcardCard.findUnique({ where: { id: cardId } });
    if (!card) return;

    // Leitner-inspired SM-2 algorithm
    const ratingMap = { again: 0, hard: 1, good: 3, easy: 5 };
    const q = ratingMap[rating];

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

    return this.prisma.flashcardCard.update({
      where: { id: cardId },
      data: { easeFactor, intervalDays, repetitions, dueDate },
    });
  }

  async generateDeckFromTopic(userId: string, subjectId: string, topicName: string) {
    const questions = await this.prisma.question.findMany({
      where: { subjectId, topic: { name: { contains: topicName, mode: 'insensitive' } } },
      take: 20,
    });

    const deck = await this.prisma.flashcardDeck.create({
      data: { userId, subjectId, name: `${topicName} Flashcards`, isAiGenerated: true },
    });

    const cards = questions.map((q) => ({
      deckId: deck.id,
      questionId: q.id,
      frontText: q.questionText,
      backText: `${q.correctAnswer}: ${q.explanationEn || 'See explanation'}`,
    }));

    await this.prisma.flashcardCard.createMany({ data: cards });
    return { deck, cardCount: cards.length };
  }
}
