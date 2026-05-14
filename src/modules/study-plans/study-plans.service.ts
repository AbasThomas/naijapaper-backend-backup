import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AiService } from '../ai/ai.service';

@Injectable()
export class StudyPlansService {
  constructor(
    private prisma: PrismaService,
    private aiService: AiService,
  ) {}

  async getMyPlan(userId: string) {
    const plan = await this.prisma.studyPlan.findUnique({
      where: { userId },
      include: { tasks: { orderBy: { dayNumber: 'asc' } } },
    });
    // Return existing plan if available; only generate if none exists AND user has an exam date
    if (plan) return plan;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { examDate: true },
    });
    if (!user?.examDate) {
      return { tasks: [], message: 'Set your exam date to generate a study plan' };
    }

    return this.generatePlan(userId);
  }

  async generatePlan(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { examDate: true },
    });

    if (!user?.examDate) {
      return { tasks: [], message: 'Set your exam date in your profile to generate a study plan' };
    }

    const weakTopics = await this.prisma.userProgress.findMany({
      where: { userId, accuracyPct: { lt: 60 } },
      include: { topic: { select: { name: true } } },
      orderBy: { accuracyPct: 'asc' },
      take: 10,
    });

    const topicNames = weakTopics.map((t) => t.topic.name);
    const examDate = user.examDate;

    let planJson: any[] = [];
    try {
      // Race AI call against a 15s timeout so the endpoint never hangs
      planJson = await Promise.race([
        this.aiService.generateStudyPlan(userId, examDate, topicNames),
        new Promise<any[]>((_, reject) =>
          setTimeout(() => reject(new Error('AI timeout')), 15000),
        ),
      ]);
    } catch {
      // Fallback: generate a simple plan without AI
      planJson = this.buildFallbackPlan(examDate, topicNames);
    }

    const plan = await this.prisma.studyPlan.upsert({
      where: { userId },
      create: { userId, examDate, planJson },
      update: { examDate, planJson, generatedAt: new Date() },
    });

    await this.prisma.studyTask.deleteMany({ where: { planId: plan.id } });
    if (Array.isArray(planJson) && planJson.length > 0) {
      await this.prisma.studyTask.createMany({
        data: planJson.map((day: any) => ({
          planId: plan.id,
          dayNumber: day.day,
          subject: day.subject,
          topics: day.topics || [],
          taskType: day.taskType,
          estimatedMinutes: day.estimatedMinutes || 30,
        })),
      });
    }

    return this.prisma.studyPlan.findUnique({
      where: { userId },
      include: { tasks: { orderBy: { dayNumber: 'asc' } } },
    });
  }

  private buildFallbackPlan(examDate: Date, weakTopics: string[]): any[] {
    const days = Math.min(30, Math.max(1,
      Math.ceil((examDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
    ));
    const taskTypes = ['drill', 'mock', 'flashcards', 'review'];
    return Array.from({ length: days }, (_, i) => ({
      day: i + 1,
      subject: 'General',
      topics: weakTopics.slice(0, 2),
      taskType: taskTypes[i % taskTypes.length],
      estimatedMinutes: 30,
    }));
  }

  async completeTask(userId: string, taskId: string) {
    const plan = await this.prisma.studyPlan.findUnique({ where: { userId } });
    if (!plan) return { error: 'No study plan found' };

    return this.prisma.studyTask.update({
      where: { id: taskId },
      data: { isCompleted: true, completedAt: new Date() },
    });
  }
}
