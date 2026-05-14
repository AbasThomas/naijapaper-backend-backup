import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import * as admin from 'firebase-admin';

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private firebaseApp: admin.app.App;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  onModuleInit() {
    try {
      const projectId = this.config.get('FIREBASE_PROJECT_ID');
      if (!projectId) {
        this.logger.warn('Firebase not configured — push notifications disabled');
        return;
      }
      this.firebaseApp = admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          privateKey: this.config.get('FIREBASE_PRIVATE_KEY')?.replace(/\\n/g, '\n'),
          clientEmail: this.config.get('FIREBASE_CLIENT_EMAIL'),
        }),
      });
      this.logger.log('Firebase Admin SDK initialised');
    } catch (e) {
      this.logger.error('Firebase init failed:', e.message);
    }
  }

  async sendToUser(
    userId: string,
    payload: { title: string; body: string; type: string; data?: Record<string, string> },
  ) {
    // Save notification to DB
    await this.prisma.notification.create({
      data: {
        userId,
        type: payload.type as any,
        title: payload.title,
        body: payload.body,
        dataJson: payload.data || {},
      },
    });

    // Get user FCM token
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fcmToken: true },
    });

    if (user?.fcmToken && this.firebaseApp) {
      await this.sendPush(user.fcmToken, payload.title, payload.body, payload.data);
    }
  }

  async sendToMultiple(userIds: string[], payload: { title: string; body: string; type: string }) {
    for (const userId of userIds) {
      await this.sendToUser(userId, payload).catch((e) =>
        this.logger.warn(`Failed to notify ${userId}: ${e.message}`),
      );
    }
  }

  private async sendPush(
    fcmToken: string,
    title: string,
    body: string,
    data?: Record<string, string>,
  ) {
    if (!this.firebaseApp) return;
    try {
      await admin.messaging(this.firebaseApp).send({
        token: fcmToken,
        notification: { title, body },
        data: data || {},
        android: { priority: 'high' },
        apns: { payload: { aps: { sound: 'default' } } },
      });
    } catch (e) {
      this.logger.warn(`Push failed for token: ${e.message}`);
    }
  }

  async getUserNotifications(userId: string, page = 1, limit = 20) {
    const p = Math.max(1, Number(page) || 1);
    const l = Math.min(100, Math.max(1, Number(limit) || 20));
    const [notifications, total] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (p - 1) * l,
        take: l,
      }),
      this.prisma.notification.count({ where: { userId } }),
    ]);
    return { notifications, total, unread: notifications.filter((n) => !n.readAt).length };
  }

  async markRead(userId: string, notificationId: string) {
    return this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
