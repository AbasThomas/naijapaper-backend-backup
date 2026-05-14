import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { NotificationsService } from '../modules/notifications/notifications.service';

@Processor('notification')
export class NotificationWorker {
  private readonly logger = new Logger(NotificationWorker.name);

  constructor(private notificationsService: NotificationsService) {}

  @Process('exam-reminder')
  async handleExamReminder(
    job: Job<{ userId: string; eventTitle: string; daysUntil: number; deadline: Date }>,
  ) {
    const { userId, eventTitle, daysUntil } = job.data;
    this.logger.log(`Sending exam reminder to ${userId}: ${daysUntil} days until ${eventTitle}`);

    const messages: Record<number, string> = {
      30: `📅 30 days to go! ${eventTitle} is coming up. Keep up your daily drills!`,
      7: `⏰ One week left! ${eventTitle} is in 7 days. Time to step up your practice!`,
      1: `🚨 Tomorrow is the day! ${eventTitle} is TOMORROW. You've got this, Naija champion!`,
    };

    await this.notificationsService.sendToUser(userId, {
      title: `📚 Exam Reminder: ${eventTitle}`,
      body: messages[daysUntil] || `${eventTitle} is coming up in ${daysUntil} days!`,
      type: 'EXAM_REMINDER',
    });
  }

  @Process('streak-alert')
  async handleStreakAlert(job: Job<{ userId: string; streakDays: number }>) {
    const { userId, streakDays } = job.data;
    await this.notificationsService.sendToUser(userId, {
      title: '🔥 Your streak is at risk!',
      body: `You haven't practiced today. Keep your ${streakDays}-day streak alive!`,
      type: 'STREAK_ALERT',
    });
  }
}
