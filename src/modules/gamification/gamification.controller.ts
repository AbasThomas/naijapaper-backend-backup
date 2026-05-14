import { Controller, Get, Post, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery, ApiParam } from '@nestjs/swagger';
import { GamificationService } from './gamification.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Gamification')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class GamificationController {
  constructor(private gamificationService: GamificationService) {}

  @Get('leaderboard')
  @ApiOperation({ summary: 'Weekly XP leaderboard — scope: national | state | exam. Resets every Monday 00:00 WAT.' })
  @ApiQuery({ name: 'scope', required: false, enum: ['national', 'state', 'exam'], description: 'Leaderboard scope' })
  @ApiQuery({ name: 'exam', required: false, description: 'Exam type filter (e.g. WAEC, JAMB) — used when scope=exam' })
  @ApiQuery({ name: 'state', required: false, description: 'State filter (e.g. Lagos) — used when scope=state' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max entries to return (default 50)' })
  getLeaderboard(
    @CurrentUser('id') userId: string,
    @Query('scope') scope: 'national' | 'state' | 'exam' = 'national',
    @Query('exam') exam?: string,
    @Query('state') state?: string,
    @Query('limit') limit = 50,
  ) {
    const filter = scope === 'exam' ? exam : scope === 'state' ? state : undefined;
    return this.gamificationService.getLeaderboard(scope, filter, +limit);
  }

  @Get('leaderboard/me')
  @ApiOperation({ summary: "Get current user's rank and XP in the leaderboard" })
  @ApiQuery({ name: 'scope', required: false, enum: ['national', 'state', 'exam'] })
  @ApiQuery({ name: 'exam', required: false })
  @ApiQuery({ name: 'state', required: false })
  getMyRank(
    @CurrentUser('id') userId: string,
    @Query('scope') scope = 'national',
    @Query('exam') exam?: string,
    @Query('state') state?: string,
  ) {
    const filter = scope === 'exam' ? exam : scope === 'state' ? state : undefined;
    return this.gamificationService.getUserRank(userId, scope, filter);
  }

  @Get('achievements')
  @ApiOperation({ summary: 'All 24 achievements with earned/locked status and earnedAt date' })
  getAchievements(@CurrentUser('id') userId: string) {
    return this.gamificationService.getAchievements(userId);
  }

  @Get('achievements/progress')
  @ApiOperation({ summary: 'Progress towards locked achievements — XP, level info, question/mock/streak counts, next milestones' })
  getAchievementsProgress(@CurrentUser('id') userId: string) {
    return this.gamificationService.getAchievementsProgress(userId);
  }

  @Get('challenges/active')
  @ApiOperation({ summary: 'Get currently active weekly challenges' })
  getActiveChallenges() {
    return this.gamificationService.getActiveChallenges();
  }

  @Post('challenges/:id/join')
  @ApiOperation({ summary: 'Join a challenge' })
  @ApiParam({ name: 'id', description: 'Challenge ID' })
  joinChallenge(@CurrentUser('id') userId: string, @Param('id') challengeId: string) {
    return this.gamificationService.joinChallenge(userId, challengeId);
  }

  @Get('challenges/:id/leaderboard')
  @ApiOperation({ summary: 'Top 10 participants in a specific challenge' })
  @ApiParam({ name: 'id', description: 'Challenge ID' })
  getChallengeLeaderboard(@Param('id') challengeId: string, @Query('limit') limit = 10) {
    return this.gamificationService.getChallengeLeaderboard(challengeId, +limit);
  }
}
