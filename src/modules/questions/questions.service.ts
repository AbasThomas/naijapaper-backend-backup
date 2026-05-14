import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class QuestionsService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: {
    subject?: string;
    topic?: string;
    year?: number;
    difficulty?: string;
    type?: string;
    q?: string;
    page?: number;
    limit?: number;
  }) {
    const { subject, topic, difficulty, type, q } = query;
    const year = query.year ? Number(query.year) : undefined;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const where: any = { isActive: true };

    if (subject) where.subjectId = subject;
    if (topic) where.topicId = topic;
    if (year) where.year = Number(year);
    if (difficulty) where.difficulty = difficulty;
    if (type) where.type = type;
    if (q) where.questionText = { contains: q, mode: 'insensitive' };

    const [questions, total] = await Promise.all([
      this.prisma.question.findMany({
        where,
        include: { subject: { select: { name: true } }, topic: { select: { name: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.question.count({ where }),
    ]);

    return { questions, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string) {
    return this.prisma.question.findUnique({
      where: { id },
      include: {
        subject: true,
        topic: true,
        aiExplanationCache: true,
      },
    });
  }
}
