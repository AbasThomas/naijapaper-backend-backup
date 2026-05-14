import { Processor, Process } from '@nestjs/bull';
import { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { AiService } from '../modules/ai/ai.service';
import { ChatGateway } from '../gateways/chat.gateway';
import { PrismaService } from '../prisma/prisma.service';

@Processor('ai-moderation')
export class AiModerationWorker {
  private readonly logger = new Logger(AiModerationWorker.name);

  constructor(
    private aiService: AiService,
    private chatGateway: ChatGateway,
    private prisma: PrismaService,
  ) {}

  @Process('moderate')
  async handleModeration(job: Job<{ messageId: string; groupId: string; content: string }>) {
    const { messageId, groupId, content } = job.data;

    // Get group subject
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: { subject: { select: { name: true } } },
    });

    const subject = group?.subject?.name || 'General';

    try {
      const result = await this.aiService.moderateMessage(content, subject);
      if (!result.safe && result.correction) {
        await this.chatGateway.postAiCorrection(groupId, result.correction, messageId);
        this.logger.log(`AI correction posted in group ${groupId}`);
      }
    } catch (e) {
      this.logger.error(`Moderation failed for message ${messageId}:`, e.message);
    }
  }
}
