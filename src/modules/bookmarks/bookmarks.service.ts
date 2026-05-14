import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class BookmarksService {
  constructor(private prisma: PrismaService) {}

  async getBookmarks(userId: string) {
    return this.prisma.bookmark.findMany({
      where: { userId },
      include: {
        question: {
          include: { subject: { select: { name: true } }, topic: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addBookmark(userId: string, questionId: string) {
    return this.prisma.bookmark.upsert({
      where: { userId_questionId: { userId, questionId } },
      create: { userId, questionId },
      update: {},
    });
  }

  async removeBookmark(userId: string, questionId: string) {
    await this.prisma.bookmark.deleteMany({ where: { userId, questionId } });
    return { removed: true };
  }
}
