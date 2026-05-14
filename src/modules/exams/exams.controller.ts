import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { ExamsService } from './exams.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Exams')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('exams')
export class ExamsController {
  constructor(private examsService: ExamsService) {}

  @Post('create')
  @ApiOperation({ summary: 'Create a new mock exam session — returns sessionId + questions (without correct answers)' })
  @ApiBody({ schema: { example: { examType: 'WAEC', subjects: ['subject-uuid'], questionCount: 40, timed: true, aiProctor: false, yearFrom: 2015, yearTo: 2024 } } })
  createExam(@CurrentUser('id') userId: string, @Body() dto: any) {
    return this.examsService.createExam(userId, dto);
  }

  @Get('recent')
  @ApiOperation({ summary: "Get user's last 10 submitted exam sessions" })
  getRecent(@CurrentUser('id') userId: string) {
    return this.examsService.getRecent(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get exam session state — used for app restart recovery during an active exam' })
  @ApiParam({ name: 'id', description: 'Exam session ID' })
  getSession(@CurrentUser('id') userId: string, @Param('id') sessionId: string) {
    return this.examsService.getSession(userId, sessionId);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit all answers — returns score, percentile, XP earned, streak' })
  @ApiParam({ name: 'id', description: 'Exam session ID' })
  @ApiBody({ schema: { example: { answers: { 'question-uuid-1': 'A', 'question-uuid-2': 'C' } } } })
  submitExam(
    @CurrentUser('id') userId: string,
    @Param('id') sessionId: string,
    @Body('answers') answers: Record<string, string>,
  ) {
    return this.examsService.submitExam(userId, sessionId, answers);
  }

  @Get(':id/results')
  @ApiOperation({ summary: 'Get full results breakdown with subject-level stats' })
  @ApiParam({ name: 'id', description: 'Exam session ID' })
  getResults(@Param('id') sessionId: string) {
    return this.examsService.getResults(sessionId);
  }

  @Get(':id/review')
  @ApiOperation({ summary: 'Get question-by-question review with correct answers and cached AI explanations' })
  @ApiParam({ name: 'id', description: 'Exam session ID' })
  getReview(@Param('id') sessionId: string) {
    return this.examsService.getReview(sessionId);
  }
}
