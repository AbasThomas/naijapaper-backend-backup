import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SubjectsService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.subject.findMany({
      where: { isActive: true },
      include: { topics: { orderBy: { syllabusPosition: 'asc' } } },
      orderBy: { name: 'asc' },
    });
  }

  async getBundle(id: string) {
    // Returns metadata for offline bundle — actual ZIP generation is async
    const subject = await this.prisma.subject.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
    return {
      subject,
      bundleUrl: `/api/v1/subjects/${id}/bundle/download`,
      estimatedSizeMb: subject?.downloadSizeMb || 0,
    };
  }
}
