import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { CommunityService } from './community.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Community')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class CommunityController {
  constructor(private communityService: CommunityService) {}

  @Get('groups')
  @ApiOperation({ summary: 'List study groups — sorted by activity. Filter by examType or subjectId.' })
  @ApiQuery({ name: 'examType', required: false, description: 'e.g. WAEC, JAMB' })
  @ApiQuery({ name: 'subjectId', required: false })
  @ApiQuery({ name: 'limit', required: false })
  getGroups(@Query() query: any) {
    return this.communityService.getGroups(query);
  }

  @Post('groups')
  @ApiOperation({ summary: 'Create a new study group (premium feature)' })
  @ApiBody({ schema: { example: { name: 'WAEC 2026 Chemistry', examType: 'WAEC', subjectId: 'subject-uuid' } } })
  createGroup(@CurrentUser('id') userId: string, @Body() dto: any) {
    return this.communityService.createGroup(userId, dto);
  }

  @Get('groups/:id/messages')
  @ApiOperation({ summary: 'Paginated message history for a group — use cursor for pagination, real-time via WebSocket' })
  @ApiParam({ name: 'id', description: 'Group ID' })
  @ApiQuery({ name: 'cursor', required: false, description: 'Last message ID for cursor-based pagination' })
  getGroupMessages(@Param('id') groupId: string, @Query('cursor') cursor?: string) {
    return this.communityService.getGroupMessages(groupId, cursor);
  }

  @Post('groups/:id/join')
  @ApiOperation({ summary: 'Join a study group' })
  @ApiParam({ name: 'id', description: 'Group ID' })
  joinGroup(@CurrentUser('id') userId: string, @Param('id') groupId: string) {
    return this.communityService.joinGroup(groupId, userId);
  }

  @Post('groups/:id/leave')
  @ApiOperation({ summary: 'Leave a study group' })
  @ApiParam({ name: 'id', description: 'Group ID' })
  leaveGroup(@CurrentUser('id') userId: string, @Param('id') groupId: string) {
    return this.communityService.leaveGroup(groupId, userId);
  }

  @Get('forums/questions')
  @ApiOperation({ summary: 'Paginated forum questions — filter: all | unanswered | hot. Sort by votes or date.' })
  @ApiQuery({ name: 'subjectId', required: false })
  @ApiQuery({ name: 'filter', required: false, description: 'all | unanswered | hot' })
  @ApiQuery({ name: 'q', required: false, description: 'Search query' })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  getForumQuestions(@Query() query: any) {
    return this.communityService.getForumQuestions(query);
  }

  @Post('forums/questions')
  @ApiOperation({ summary: 'Post a new forum question' })
  @ApiBody({ schema: { example: { title: 'How do I solve quadratic equations?', body: 'I need help with factorization', subjectId: 'subject-uuid', tags: ['math', 'algebra'] } } })
  createForumQuestion(@CurrentUser('id') userId: string, @Body() dto: any) {
    return this.communityService.createForumQuestion(userId, dto);
  }

  @Get('forums/questions/:id')
  @ApiOperation({ summary: 'Get a forum question with all threaded answers sorted by votes' })
  @ApiParam({ name: 'id', description: 'Forum question ID' })
  getForumQuestion(@Param('id') id: string) {
    return this.communityService.getForumQuestion(id);
  }

  @Post('forums/questions/:id/answers')
  @ApiOperation({ summary: 'Post an answer to a forum question' })
  @ApiParam({ name: 'id', description: 'Forum question ID' })
  @ApiBody({ schema: { example: { body: 'Use the quadratic formula: x = (-b ± √(b²-4ac)) / 2a' } } })
  postAnswer(
    @CurrentUser('id') userId: string,
    @Param('id') questionId: string,
    @Body('body') body: string,
  ) {
    return this.communityService.postAnswer(userId, questionId, body);
  }

  @Post('forums/answers/:id/vote')
  @ApiOperation({ summary: 'Upvote (+1) or downvote (-1) a forum answer' })
  @ApiParam({ name: 'id', description: 'Answer ID' })
  @ApiBody({ schema: { example: { vote: 1 }, description: 'vote: 1 (upvote) or -1 (downvote)' } })
  voteAnswer(
    @CurrentUser('id') userId: string,
    @Param('id') answerId: string,
    @Body('vote') vote: 1 | -1,
  ) {
    return this.communityService.voteAnswer(userId, answerId, vote);
  }

  @Post('forums/questions/:id/vote')
  @ApiOperation({ summary: 'Upvote (+1) or downvote (-1) a forum question' })
  @ApiParam({ name: 'id', description: 'Question ID' })
  @ApiBody({ schema: { example: { vote: 1 } } })
  voteQuestion(
    @CurrentUser('id') userId: string,
    @Param('id') questionId: string,
    @Body('vote') vote: 1 | -1,
  ) {
    return this.communityService.voteQuestion(userId, questionId, vote);
  }

  @Post('forums/answers/:id/accept')
  @ApiOperation({ summary: 'Mark an answer as accepted (question author only)' })
  @ApiParam({ name: 'id', description: 'Answer ID' })
  acceptAnswer(
    @CurrentUser('id') userId: string,
    @Param('id') answerId: string,
  ) {
    return this.communityService.acceptAnswer(userId, answerId);
  }

  @Get('forums/trending')
  @ApiOperation({ summary: 'Top 5 trending forum questions by vote count' })
  getTrendingQuestions() {
    return this.communityService.getTrendingQuestions();
  }

  @Get('live-rooms/upcoming')
  @ApiOperation({ summary: 'Upcoming live study rooms (v1.1 feature — Agora/LiveKit integration)' })
  getUpcomingLiveRooms() {
    return this.communityService.getUpcomingLiveRooms();
  }
}
