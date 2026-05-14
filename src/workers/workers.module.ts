import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../prisma/prisma.module';
import { AiModule } from '../modules/ai/ai.module';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { StudyPlansModule } from '../modules/study-plans/study-plans.module';
import { DrillsModule } from '../modules/drills/drills.module';
import { GamificationModule } from '../modules/gamification/gamification.module';
import { AiModerationWorker } from './ai-moderation.worker';
import { NotificationWorker } from './notification.worker';
import { AiProctorWorker } from './ai-proctor.worker';
import { StudyPlanWorker } from './study-plan.worker';
import { DailyDrillsWorker } from './daily-drills.worker';
import { ChatGateway } from '../gateways/chat.gateway';
import { JwtModule } from '@nestjs/jwt';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        redis: config.get('REDIS_URL', 'redis://localhost:6379'),
      }),
    }),
    BullModule.registerQueue(
      { name: 'ai-moderation' },
      { name: 'notification' },
      { name: 'ai-proctor' },
      { name: 'study-plan' },
      { name: 'daily-drills' },
    ),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get('JWT_ACCESS_SECRET'),
      }),
    }),
    PrismaModule,
    AiModule,
    NotificationsModule,
    StudyPlansModule,
    DrillsModule,
    GamificationModule,
  ],
  providers: [
    AiModerationWorker,
    NotificationWorker,
    AiProctorWorker,
    StudyPlanWorker,
    DailyDrillsWorker,
    ChatGateway,
  ],
})
export class WorkersModule {}
