import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody } from '@nestjs/swagger';
import { DrillsService } from './drills.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Drills')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('drills')
export class DrillsController {
  constructor(private drillsService: DrillsService) {}

  @Get('today')
  @ApiOperation({ summary: "Get today's 5 personalised drill questions — adaptive to weakest topics" })
  getTodayDrill(@CurrentUser('id') userId: string) {
    return this.drillsService.getTodayDrill(userId);
  }

  @Post('complete')
  @ApiOperation({ summary: 'Submit drill answers — updates streak, awards XP (10 per correct answer)' })
  @ApiBody({ schema: { example: { answers: { 'question-uuid-1': 'B', 'question-uuid-2': 'A' } } } })
  completeDrill(
    @CurrentUser('id') userId: string,
    @Body('answers') answers: Record<string, string>,
  ) {
    return this.drillsService.completeDrill(userId, answers);
  }
}
