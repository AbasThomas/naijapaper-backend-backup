import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery, ApiParam, ApiBody } from '@nestjs/swagger';
import { TrackerService } from './tracker.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Tracker')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tracker')
export class TrackerController {
  constructor(private trackerService: TrackerService) {}

  @Get('exams')
  @ApiOperation({ summary: 'Upcoming exam dates — WAEC, JAMB, NECO registration windows and exam days' })
  getExams() {
    return this.trackerService.getExams();
  }

  @Get('scholarships')
  @ApiOperation({ summary: 'Scholarship opportunities — optionally filter by state' })
  @ApiQuery({ name: 'state', required: false, description: 'State name (e.g. Lagos) to filter local scholarships' })
  getScholarships(@Query('state') state?: string) {
    return this.trackerService.getScholarships(state);
  }

  @Get(':type/:id')
  @ApiOperation({ summary: 'Get full detail for one exam or scholarship item' })
  @ApiParam({ name: 'type', description: 'Item type: exam | scholarship' })
  @ApiParam({ name: 'id', description: 'Tracker event ID' })
  getTrackerItem(@Param('type') type: string, @Param('id') id: string) {
    return this.trackerService.getTrackerItem(type, id);
  }

  @Post('reminders')
  @ApiOperation({ summary: 'Set BullMQ push reminders for an event — fires at 30d, 7d, 1d before deadline' })
  @ApiBody({ schema: { example: { trackerEventId: 'event-uuid' } } })
  setReminder(
    @CurrentUser('id') userId: string,
    @Body('trackerEventId') trackerEventId: string,
  ) {
    return this.trackerService.setReminder(userId, trackerEventId);
  }
}
