import { Controller, Get, Post, Patch, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam } from '@nestjs/swagger';
import { StudyPlansService } from './study-plans.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Study Plans')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('study-plans')
export class StudyPlansController {
  constructor(private studyPlansService: StudyPlansService) {}

  @Get('me')
  @ApiOperation({ summary: "Get user's AI-generated 30-day study plan. Requires exam date to be set in profile." })
  getMyPlan(@CurrentUser('id') userId: string) {
    return this.studyPlansService.getMyPlan(userId);
  }

  @Post('regenerate')
  @ApiOperation({ summary: 'Regenerate study plan based on latest performance and exam date' })
  regeneratePlan(@CurrentUser('id') userId: string) {
    return this.studyPlansService.generatePlan(userId);
  }

  @Patch('me/tasks/:taskId')
  @ApiOperation({ summary: 'Mark a study task as completed' })
  @ApiParam({ name: 'taskId', description: 'Study task ID' })
  completeTask(@CurrentUser('id') userId: string, @Param('taskId') taskId: string) {
    return this.studyPlansService.completeTask(userId, taskId);
  }
}
