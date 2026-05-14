import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { ParentsService } from './parents.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Parents')
@Controller('parents')
export class ParentsController {
  constructor(private parentsService: ParentsService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('invite')
  @ApiOperation({ summary: 'Generate a 6-digit PIN for parent linking — valid for 24 hours' })
  generateInvite(@CurrentUser('id') userId: string) {
    return this.parentsService.generateInvite(userId);
  }

  @Public()
  @Post('join')
  @ApiOperation({ summary: 'Link parent to student via 6-digit PIN — returns a read-only parent JWT (90 days)' })
  @ApiBody({ schema: { example: { pin: '491678', parentName: 'Mrs Okeke' } } })
  joinAsParent(@Body('pin') pin: string, @Body('parentName') parentName?: string) {
    return this.parentsService.joinAsParent(pin, parentName);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('students/:id/summary')
  @ApiOperation({ summary: "Parent view: student's streak, recent mock average, weakest topic, days until exam" })
  @ApiParam({ name: 'id', description: 'Student user ID' })
  getStudentSummary(@Param('id') studentId: string) {
    return this.parentsService.getStudentSummary(studentId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('students/:id/heatmap')
  @ApiOperation({ summary: "Parent view: read-only topic mastery heatmap" })
  @ApiParam({ name: 'id', description: 'Student user ID' })
  getStudentHeatmap(@Param('id') studentId: string) {
    return this.parentsService.getStudentHeatmap(studentId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('students/:id/activity')
  @ApiOperation({ summary: "Parent view: activity log — exam sessions and drills for last N days" })
  @ApiParam({ name: 'id', description: 'Student user ID' })
  @ApiQuery({ name: 'days', required: false, description: 'Number of days to look back (default 7)' })
  getStudentActivity(@Param('id') studentId: string, @Query('days') days = 7) {
    return this.parentsService.getStudentActivity(studentId, +days);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('notifications/preferences')
  @ApiOperation({ summary: "Register parent's FCM token for push notifications about their child" })
  @ApiBody({ schema: { example: { pin: '491678', fcmToken: 'fcm-parent-device-token' } } })
  updateNotificationPreferences(
    @Body('pin') pin: string,
    @Body('fcmToken') fcmToken: string,
  ) {
    return this.parentsService.updateParentFcm(pin, fcmToken);
  }
}
