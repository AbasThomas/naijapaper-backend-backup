import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { sanitizeHtml, sanitizeMarkdown, sanitizePlainText, truncateText } from '../../common/utils/sanitizer.util';

@Injectable()
export class CommunityService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
  ) {}

  // ─── Groups ───────────────────────────────────────────────────────────────

  async getGroups(query: { examType?: string; subjectId?: string; limit?: number }) {
    const { examType, subjectId } = query;
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    return this.prisma.group.findMany({
      where: {
        isPublic: true,
        ...(examType && { examType: examType as any }),
        ...(subjectId && { subjectId }),
      },
      include: { subject: { select: { name: true } }, _count: { select: { members: true, messages: true } } },
      orderBy: { messages: { _count: 'desc' } },
      take: limit,
    });
  }

  async createGroup(userId: string, dto: { name: string; subjectId?: string; examType?: string }) {
    // Sanitize and validate input
    const sanitizedName = sanitizePlainText(dto.name);
    if (!sanitizedName || sanitizedName.length < 3) {
      throw new BadRequestException('Group name must be at least 3 characters');
    }
    if (sanitizedName.length > 100) {
      throw new BadRequestException('Group name must be less than 100 characters');
    }

    const group = await this.prisma.group.create({
      data: {
        name: sanitizedName,
        subjectId: dto.subjectId,
        examType: dto.examType as any,
        createdBy: userId,
      },
    });
    
    // Auto-join creator
    await this.prisma.groupMember.create({ data: { groupId: group.id, userId } });
    await this.prisma.group.update({ where: { id: group.id }, data: { memberCount: 1 } });
    return group;
  }

  async getGroupMessages(groupId: string, cursor?: string, limit = 50) {
    const messages = await this.prisma.groupMessage.findMany({
      where: { groupId },
      include: { sender: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
    });
    return messages.reverse();
  }

  async joinGroup(groupId: string, userId: string) {
    await this.prisma.groupMember.upsert({
      where: { groupId_userId: { groupId, userId } },
      create: { groupId, userId },
      update: {},
    });
    await this.prisma.group.update({
      where: { id: groupId },
      data: { memberCount: { increment: 1 } },
    });
    return { joined: true };
  }

  async leaveGroup(groupId: string, userId: string) {
    await this.prisma.groupMember.deleteMany({ where: { groupId, userId } });
    await this.prisma.group.update({
      where: { id: groupId },
      data: { memberCount: { decrement: 1 } },
    });
    return { left: true };
  }

  // ─── Forum ────────────────────────────────────────────────────────────────

  async getForumQuestions(query: {
    subjectId?: string;
    filter?: string;
    q?: string;
    page?: number;
    limit?: number;
  }) {
    const { subjectId, filter, q } = query;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const where: any = {};
    if (subjectId) where.subjectId = subjectId;
    if (q) where.title = { contains: q, mode: 'insensitive' };
    if (filter === 'unanswered') where.answerCount = 0;

    const [questions, total] = await Promise.all([
      this.prisma.forumQuestion.findMany({
        where,
        include: {
          author: { select: { id: true, name: true, avatarUrl: true } },
          _count: { select: { answers: true } },
        },
        orderBy: filter === 'hot' ? { voteCount: 'desc' } : { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.forumQuestion.count({ where }),
    ]);

    return { questions, total, page, totalPages: Math.ceil(total / limit) };
  }

  async createForumQuestion(userId: string, dto: { title: string; body: string; subjectId?: string; tags?: string[] }) {
    // Sanitize and validate input
    const sanitizedTitle = sanitizePlainText(dto.title);
    if (!sanitizedTitle || sanitizedTitle.length < 10) {
      throw new BadRequestException('Question title must be at least 10 characters');
    }
    if (sanitizedTitle.length > 200) {
      throw new BadRequestException('Question title must be less than 200 characters');
    }

    const sanitizedBody = sanitizeMarkdown(dto.body);
    if (!sanitizedBody || sanitizedBody.length < 20) {
      throw new BadRequestException('Question body must be at least 20 characters');
    }
    if (sanitizedBody.length > 5000) {
      throw new BadRequestException('Question body must be less than 5000 characters');
    }

    // Sanitize tags
    const sanitizedTags = (dto.tags || [])
      .map(tag => sanitizePlainText(tag))
      .filter(tag => tag && tag.length > 0)
      .slice(0, 5); // Max 5 tags

    return this.prisma.forumQuestion.create({
      data: {
        title: sanitizedTitle,
        body: sanitizedBody,
        subjectId: dto.subjectId,
        authorId: userId,
        tags: sanitizedTags,
      },
    });
  }

  async getForumQuestion(id: string) {
    return this.prisma.forumQuestion.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true } },
        answers: {
          include: { author: { select: { id: true, name: true, avatarUrl: true } } },
          orderBy: [{ isAccepted: 'desc' }, { voteCount: 'desc' }],
        },
      },
    });
  }

  async postAnswer(userId: string, questionId: string, body: string) {
    // Sanitize and validate input
    const sanitizedBody = sanitizeMarkdown(body);
    if (!sanitizedBody || sanitizedBody.length < 10) {
      throw new BadRequestException('Answer must be at least 10 characters');
    }
    if (sanitizedBody.length > 5000) {
      throw new BadRequestException('Answer must be less than 5000 characters');
    }

    const answer = await this.prisma.forumAnswer.create({
      data: {
        questionId,
        authorId: userId,
        body: sanitizedBody,
      },
    });
    
    await this.prisma.forumQuestion.update({
      where: { id: questionId },
      data: { answerCount: { increment: 1 } },
    });
    
    return answer;
  }

  async voteAnswer(userId: string, answerId: string, vote: 1 | -1) {
    return this.prisma.forumAnswer.update({
      where: { id: answerId },
      data: { voteCount: { increment: vote } },
    });
  }

  async voteQuestion(userId: string, questionId: string, vote: 1 | -1) {
    return this.prisma.forumQuestion.update({
      where: { id: questionId },
      data: { voteCount: { increment: vote } },
    });
  }

  async getTrendingQuestions() {
    return this.prisma.forumQuestion.findMany({
      include: { author: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: { voteCount: 'desc' },
      take: 5,
    });
  }

  async acceptAnswer(userId: string, answerId: string) {
    const answer = await this.prisma.forumAnswer.findUnique({
      where: { id: answerId },
      include: { question: true },
    });
    if (!answer) throw new NotFoundException('Answer not found');
    if (answer.question.authorId !== userId) {
      throw new ForbiddenException('Only the question author can accept an answer');
    }
    // Unaccept any previously accepted answer
    await this.prisma.forumAnswer.updateMany({
      where: { questionId: answer.questionId, isAccepted: true },
      data: { isAccepted: false },
    });
    return this.prisma.forumAnswer.update({
      where: { id: answerId },
      data: { isAccepted: true },
    });
  }

  async getUpcomingLiveRooms() {
    // Live rooms are a v1.1 feature (Agora/LiveKit integration)
    // Return placeholder structure for now
    return {
      rooms: [],
      message: 'Live Study Rooms coming in v1.1',
    };
  }
}
