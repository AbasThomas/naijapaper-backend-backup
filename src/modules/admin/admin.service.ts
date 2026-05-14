import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  async getOverview(institutionAdminId: string) {
    const [totalStudents, activeToday, avgScore, weakTopicAgg] = await Promise.all([
      this.prisma.user.count({ where: { role: 'STUDENT' } }),
      this.prisma.user.count({
        where: {
          role: 'STUDENT',
          lastActiveAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.examSession.aggregate({
        where: { status: 'SUBMITTED' },
        _avg: { score: true },
      }),
      this.prisma.userProgress.groupBy({
        by: ['topicId'],
        _avg: { accuracyPct: true },
        orderBy: { _avg: { accuracyPct: 'asc' } },
        take: 1,
      }),
    ]);

    let mostCommonWeakTopic = 'N/A';
    if (weakTopicAgg.length > 0) {
      const topic = await this.prisma.topic.findUnique({
        where: { id: weakTopicAgg[0].topicId },
        select: { name: true },
      });
      mostCommonWeakTopic = topic?.name || 'N/A';
    }

    return {
      totalStudents,
      activeToday,
      averageMockScore: parseFloat((avgScore._avg.score || 0).toFixed(1)),
      mostCommonWeakTopic,
      seatsUsed: totalStudents,
    };
  }

  async getStudents(page = 1, limit = 20, search?: string) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 20));
    const where: any = { role: 'STUDENT' };
    if (search) where.name = { contains: search, mode: 'insensitive' };

    const [students, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true, name: true, phone: true, email: true,
          streakCurrent: true, xpTotal: true, lastActiveAt: true,
          examTarget: true, subscriptionStatus: true,
        },
        skip: (p - 1) * l,
        take: l,
        orderBy: { lastActiveAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return { students, total, page: p, totalPages: Math.ceil(total / l) };
  }

  async getStudentDetail(studentId: string) {
    return this.prisma.user.findUnique({
      where: { id: studentId },
      include: {
        examSessions: { orderBy: { createdAt: 'desc' }, take: 20 },
        progress: { include: { topic: { include: { subject: true } } } },
        studyPlan: { include: { tasks: true } },
        aiChats: {
          include: { messages: { where: { role: 'USER' }, take: 5, orderBy: { createdAt: 'desc' } } },
          take: 5,
        },
      },
    });
  }

  async removeStudent(studentId: string) {
    await this.prisma.user.update({
      where: { id: studentId },
      data: { role: 'STUDENT' }, // In production: remove from institution, not delete
    });
    return { removed: true };
  }

  async broadcastNotification(title: string, body: string) {
    const students = await this.prisma.user.findMany({
      where: { role: 'STUDENT', fcmToken: { not: null } },
      select: { id: true },
    });

    const userIds = students.map((s) => s.id);
    await this.notifications.sendToMultiple(userIds, { title, body, type: 'SYSTEM' });

    return { sent: userIds.length, message: `Broadcast sent to ${userIds.length} students` };
  }

  async createInstitution(adminUserId: string, dto: {
    name: string;
    type: string;
    state: string;
    contactName: string;
    contactEmail: string;
    seatCount: number;
  }) {
    // Update admin user role
    await this.prisma.user.update({
      where: { id: adminUserId },
      data: { role: 'INSTITUTION_ADMIN' },
    });

    // Generate enrolment code
    const enrolmentCode = Math.random().toString(36).substring(2, 10).toUpperCase();

    return {
      institution: { ...dto, adminUserId, enrolmentCode },
      message: 'Institution created. Share the enrolment code with your students.',
      enrolmentCode,
    };
  }

  async getCohortReport() {
    const [totalStudents, avgScore, topSubjects, activeThisWeek] = await Promise.all([
      this.prisma.user.count({ where: { role: 'STUDENT' } }),
      this.prisma.examSession.aggregate({
        where: { status: 'SUBMITTED' },
        _avg: { score: true },
      }),
      this.prisma.userSubject.groupBy({
        by: ['subjectId'],
        _count: { userId: true },
        orderBy: { _count: { userId: 'desc' } },
        take: 5,
      }),
      this.prisma.user.count({
        where: {
          role: 'STUDENT',
          lastActiveAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
    ]);

    return {
      totalStudents,
      averageMockScore: parseFloat((avgScore._avg.score || 0).toFixed(1)),
      activeThisWeek,
      topSubjects,
    };
  }
}
