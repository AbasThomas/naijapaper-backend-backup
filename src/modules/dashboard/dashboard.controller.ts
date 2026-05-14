import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private dashboardService: DashboardService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Home screen data — streak, drill status, weak topics, leaderboard peek, recent mock, upcoming deadline. Single call for the entire dashboard.' })
  getSummary(@CurrentUser('id') userId: string) {
    return this.dashboardService.getSummary(userId);
  }

  @Get('upcoming')
  @ApiOperation({ summary: 'Next 5 upcoming exam/scholarship deadlines — used by the dashboard countdown card' })
  getUpcoming() {
    return this.dashboardService.getUpcoming();
  }
}
