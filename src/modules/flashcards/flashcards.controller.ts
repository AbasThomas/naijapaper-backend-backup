import { Controller, Get, Post, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiParam } from '@nestjs/swagger';
import { FlashcardsService } from './flashcards.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Flashcards')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('flashcards')
export class FlashcardsController {
  constructor(private flashcardsService: FlashcardsService) {}

  @Get('decks')
  @ApiOperation({ summary: "Get all user's flashcard decks with card counts" })
  getDecks(@CurrentUser('id') userId: string) {
    return this.flashcardsService.getDecks(userId);
  }

  @Get('due-today')
  @ApiOperation({ summary: 'Get all cards due for review today (Leitner spaced repetition scheduling)' })
  getDueToday(@CurrentUser('id') userId: string) {
    return this.flashcardsService.getDueToday(userId);
  }

  @Post('decks')
  @ApiOperation({ summary: 'Create a new flashcard deck' })
  @ApiBody({ schema: { example: { name: 'Organic Chemistry', subjectId: 'subject-uuid' } } })
  createDeck(@CurrentUser('id') userId: string, @Body() dto: any) {
    return this.flashcardsService.createDeck(userId, dto);
  }

  @Patch('cards/:id/review')
  @ApiOperation({ summary: 'Submit card review rating — updates SM-2 interval (again/hard/good/easy)' })
  @ApiParam({ name: 'id', description: 'Flashcard ID' })
  @ApiBody({ schema: { example: { rating: 'good' }, description: 'Rating: again | hard | good | easy' } })
  reviewCard(@Param('id') cardId: string, @Body('rating') rating: any) {
    return this.flashcardsService.reviewCard(cardId, rating);
  }

  @Post('generate')
  @ApiOperation({ summary: 'Generate a flashcard deck from past questions for a topic (AI-assisted)' })
  @ApiBody({ schema: { example: { subjectId: 'subject-uuid', topicName: 'Organic Chemistry' } } })
  generateDeck(
    @CurrentUser('id') userId: string,
    @Body('subjectId') subjectId: string,
    @Body('topicName') topicName: string,
  ) {
    return this.flashcardsService.generateDeckFromTopic(userId, subjectId, topicName);
  }
}
