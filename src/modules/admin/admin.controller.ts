import { Controller, Get, Post, Delete, Param, Query, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('INSTITUTION_ADMIN', 'SUPER_ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Institution dashboard overview — total students, active today, avg mock score, weakest topic' })
  getOverview(@CurrentUser('id') userId: string) {
    return this.adminService.getOverview(userId);
  }

  @Get('students')
  @ApiOperation({ summary: 'Paginated student list with streak, XP, last active, mock average' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'search', required: false, description: 'Search by student name' })
  getStudents(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('search') search?: string,
  ) {
    return this.adminService.getStudents(+page, +limit, search);
  }

  @Get('students/:id')
  @ApiOperation({ summary: 'Full student detail — heatmap, all mock history, study plan, AI query topics' })
  @ApiParam({ name: 'id', description: 'Student user ID' })
  getStudentDetail(@Param('id') studentId: string) {
    return this.adminService.getStudentDetail(studentId);
  }

  @Delete('students/:id')
  @ApiOperation({ summary: 'Remove a student from the institution' })
  @ApiParam({ name: 'id', description: 'Student user ID' })
  removeStudent(@Param('id') studentId: string) {
    return this.adminService.removeStudent(studentId);
  }

  @Post('broadcast')
  @ApiOperation({ summary: 'Send a push notification to all students in the institution' })
  @ApiBody({ schema: { example: { title: 'Mock Exam Tomorrow', body: 'Prepare well! Your WAEC mock is scheduled for tomorrow.' } } })
  broadcastNotification(
    @Body('title') title: string,
    @Body('body') body: string,
  ) {
    return this.adminService.broadcastNotification(title, body);
  }

  @Post('institutions')
  @ApiOperation({ summary: 'Create institution profile — generates enrolment code for students to join' })
  @ApiBody({ schema: { example: { name: 'Kings College Lagos', type: 'Secondary School', state: 'Lagos', contactName: 'Mr Adeyemi', contactEmail: 'admin@kings.edu.ng', seatCount: 200 } } })
  createInstitution(@CurrentUser('id') userId: string, @Body() dto: any) {
    return this.adminService.createInstitution(userId, dto);
  }

  @Get('reports/cohort')
  @ApiOperation({ summary: 'Cohort analytics — avg score, active this week, top subjects' })
  getCohortReport() {
    return this.adminService.getCohortReport();
  }
}
