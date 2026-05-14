import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody } from '@nestjs/swagger';
import { SyncService } from './sync.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Sync')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('sync')
export class SyncController {
  constructor(private syncService: SyncService) {}

  @Post('batch')
  @ApiOperation({ summary: 'Sync offline queue — processes ANSWER, PROGRESS, FLASHCARD_REVIEW, DRILL_COMPLETE actions. Returns server-authoritative state.' })
  @ApiBody({
    schema: {
      example: {
        records: [
          { action: 'ANSWER', payload: { sessionId: 'uuid', questionId: 'uuid', selectedAnswer: 'A', isCorrect: true }, clientId: 'local-1' },
          { action: 'PROGRESS', payload: { topicId: 'uuid', accuracyPct: 75, attemptsCount: 5, correctCount: 4 }, clientId: 'local-2' },
          { action: 'FLASHCARD_REVIEW', payload: { cardId: 'uuid', rating: 'good' }, clientId: 'local-3' },
          { action: 'DRILL_COMPLETE', payload: { drillId: 'uuid', score: 4 }, clientId: 'local-4' },
        ],
      },
    },
  })
  syncBatch(
    @CurrentUser('id') userId: string,
    @Body('records') records: any[],
  ) {
    return this.syncService.processBatch(userId, records);
  }
}
