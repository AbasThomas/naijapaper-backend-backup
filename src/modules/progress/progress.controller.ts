import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { ProgressService } from './progress.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Progress')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('progress')
export class ProgressController {
  constructor(private progressService: ProgressService) {}

  @Get('heatmap')
  @ApiOperation({ summary: 'Topic mastery heatmap — red (<40%), amber (40-70%), green (>70%). Filter by subject.' })
  @ApiQuery({ name: 'subject', required: false, description: 'Subject UUID to filter topics' })
  getHeatmap(@CurrentUser('id') userId: string, @Query('subject') subjectId?: string) {
    return this.progressService.getHeatmap(userId, subjectId);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Overall stats — XP, streak, accuracy %, total questions answered, mock count' })
  getSummary(@CurrentUser('id') userId: string) {
    return this.progressService.getSummary(userId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Practice hub stats — same as summary, used by the Practice screen' })
  getStats(@CurrentUser('id') userId: string) {
    return this.progressService.getStats(userId);
  }
}
