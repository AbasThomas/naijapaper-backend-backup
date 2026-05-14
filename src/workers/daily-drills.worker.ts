import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { DrillsService } from '../modules/drills/drills.service';
import { PrismaService } from '../prisma/prisma.service';
import { Cron, CronExpression } from '@nestjs/schedule';

@Processor('daily-drills')
export class DailyDrillsWorker {
  private readonly logger = new Logger(DailyDrillsWorker.name);

  constructor(
    private drillsService: DrillsService,
    private prisma: PrismaService,
  ) {}

  @Process('generate-for-user')
  async handleGenerateForUser(job: Job<{ userId: string }>) {
    const { userId } = job.data;
    try {
      await this.drillsService.getTodayDrill(userId);
      this.logger.log(`Daily drill generated for user ${userId}`);
    } catch (e) {
      this.logger.error(`Failed to generate drill for ${userId}:`, e.message);
    }
  }
}
