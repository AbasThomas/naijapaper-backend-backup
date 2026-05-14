import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { StudyPlansService } from '../modules/study-plans/study-plans.service';

@Processor('study-plan')
export class StudyPlanWorker {
  private readonly logger = new Logger(StudyPlanWorker.name);

  constructor(private studyPlansService: StudyPlansService) {}

  @Process('update')
  async handleUpdate(job: Job<{ userId: string }>) {
    const { userId } = job.data;
    this.logger.log(`Regenerating study plan for user ${userId}`);
    try {
      // Only regenerate if user has an exam date set
      await this.studyPlansService.generatePlan(userId);
      this.logger.log(`Study plan updated for user ${userId}`);
    } catch (e) {
      this.logger.warn(`Study plan update skipped for ${userId}: ${e.message}`);
    }
  }
}
