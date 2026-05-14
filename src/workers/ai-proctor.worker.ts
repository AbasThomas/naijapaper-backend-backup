import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { AiService } from '../modules/ai/ai.service';

@Processor('ai-proctor')
export class AiProctorWorker {
  private readonly logger = new Logger(AiProctorWorker.name);

  constructor(private aiService: AiService) {}

  @Process('analyze')
  async handleAnalysis(job: Job<{ sessionId: string; userId: string }>) {
    const { sessionId, userId } = job.data;
    this.logger.log(`Running AI proctor analysis for session ${sessionId}`);
    try {
      await this.aiService.generateProctorAnalysis(sessionId);
      this.logger.log(`AI proctor analysis complete for session ${sessionId}`);
    } catch (e) {
      this.logger.error(`AI proctor analysis failed:`, e.message);
    }
  }
}
