import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';

@Injectable()
export class TrackerService {
  constructor(
    private prisma: PrismaService,
    @InjectQueue('notification') private notificationQueue: Queue,
  ) {}

  async getExams() {
    const now = new Date();
    return this.prisma.trackerEvent.findMany({
      where: { type: 'EXAM', isActive: true, deadline: { gte: now } },
      orderBy: { deadline: 'asc' },
    });
  }

  async getScholarships(state?: string) {
    const now = new Date();
    return this.prisma.trackerEvent.findMany({
      where: {
        type: 'SCHOLARSHIP',
        isActive: true,
        deadline: { gte: now },
        ...(state && { OR: [{ stateSpecific: state }, { stateSpecific: null }] }),
      },
      orderBy: { deadline: 'asc' },
    });
  }

  async getTrackerItem(type: string, id: string) {
    return this.prisma.trackerEvent.findUnique({ where: { id } });
  }

  async setReminder(userId: string, trackerEventId: string) {
    const event = await this.prisma.trackerEvent.findUnique({ where: { id: trackerEventId } });
    if (!event || !event.deadline) return { error: 'Event not found' };

    // Remove existing reminder
    await this.prisma.userReminder.deleteMany({ where: { userId, trackerEventId } });

    // Create delayed BullMQ jobs for 30d, 7d, 1d before deadline
    const delays = [30, 7, 1];
    const jobIds = [];

    for (const days of delays) {
      const fireAt = new Date(event.deadline.getTime() - days * 24 * 60 * 60 * 1000);
      if (fireAt > new Date()) {
        const delay = fireAt.getTime() - Date.now();
        const job = await this.notificationQueue.add(
          'exam-reminder',
          {
            userId,
            eventTitle: event.title,
            daysUntil: days,
            deadline: event.deadline,
          },
          { delay, attempts: 3 },
        );
        jobIds.push(job.id);
      }
    }

    const reminder = await this.prisma.userReminder.create({
      data: { userId, trackerEventId, bullJobId: jobIds.join(',') },
    });

    return { reminder, jobsScheduled: jobIds.length };
  }

  async seedTrackerEvents() {
    const events = [
      {
        type: 'EXAM' as any,
        title: 'WAEC SSCE May/June 2026',
        body: 'West African Senior School Certificate Examination',
        registrationOpen: new Date('2026-01-10'),
        registrationClose: new Date('2026-02-28'),
        examDay: new Date('2026-04-14'),
        resultsDate: new Date('2026-07-15'),
        officialUrl: 'https://waec.org.ng',
        deadline: new Date('2026-02-28'),
      },
      {
        type: 'EXAM' as any,
        title: 'JAMB UTME 2026',
        body: 'Joint Admissions and Matriculation Board Unified Tertiary Matriculation Examination',
        registrationOpen: new Date('2026-01-20'),
        registrationClose: new Date('2026-03-15'),
        examDay: new Date('2026-04-20'),
        officialUrl: 'https://jamb.gov.ng',
        deadline: new Date('2026-03-15'),
      },
      {
        type: 'SCHOLARSHIP' as any,
        title: 'MTN Foundation Science & Technology Scholarship',
        body: 'For undergraduate students studying Science, Technology, Engineering or Mathematics',
        deadline: new Date('2026-05-31'),
        officialUrl: 'https://mtnfoundation.com/scholarships',
        awardAmount: '₦200,000/year',
        eligibility: ['Nigerian citizen', 'CGPA 3.5+', 'STEM course', '100 or 200 level'],
      },
      {
        type: 'SCHOLARSHIP' as any,
        title: 'Shell Nigeria Scholarship',
        body: 'For students in oil-producing communities studying engineering and sciences',
        deadline: new Date('2026-06-30'),
        officialUrl: 'https://shell.com.ng/scholarships',
        awardAmount: '₦500,000/year',
        eligibility: ['Niger Delta indigene', 'Engineering or Science course', 'First class or second class upper'],
      },
    ];

    for (const event of events) {
      await this.prisma.trackerEvent.upsert({
        where: { id: event.title.toLowerCase().replace(/ /g, '-').slice(0, 36) },
        create: event,
        update: {},
      }).catch(() => this.prisma.trackerEvent.create({ data: event }));
    }
  }
}
