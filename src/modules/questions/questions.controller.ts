import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import { QuestionsService } from './questions.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Questions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('questions')
export class QuestionsController {
  constructor(private questionsService: QuestionsService) {}

  @Get()
  @ApiOperation({ summary: 'Query the question bank — filter by subject, topic, year, difficulty, type. Full-text search with q=.' })
  @ApiQuery({ name: 'subject', required: false, description: 'Subject UUID' })
  @ApiQuery({ name: 'topic', required: false, description: 'Topic UUID' })
  @ApiQuery({ name: 'year', required: false, description: 'Exam year (e.g. 2023)' })
  @ApiQuery({ name: 'difficulty', required: false, enum: ['EASY', 'MEDIUM', 'HARD'] })
  @ApiQuery({ name: 'type', required: false, enum: ['MCQ', 'THEORY'] })
  @ApiQuery({ name: 'q', required: false, description: 'Full-text search in question text' })
  @ApiQuery({ name: 'page', required: false, description: 'Page number (default 1)' })
  @ApiQuery({ name: 'limit', required: false, description: 'Items per page (default 20, max 100)' })
  findAll(@Query() query: any) {
    return this.questionsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single question with options, correct answer, English and Pidgin explanations' })
  @ApiParam({ name: 'id', description: 'Question ID' })
  findOne(@Param('id') id: string) {
    return this.questionsService.findOne(id);
  }
}
