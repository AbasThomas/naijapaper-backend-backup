import { Controller, Get, Post, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiParam } from '@nestjs/swagger';
import { BookmarksService } from './bookmarks.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Bookmarks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('bookmarks')
export class BookmarksController {
  constructor(private bookmarksService: BookmarksService) {}

  @Get()
  @ApiOperation({ summary: "Get all user's bookmarked questions with subject and topic info" })
  getBookmarks(@CurrentUser('id') userId: string) {
    return this.bookmarksService.getBookmarks(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Bookmark a question for later review' })
  @ApiBody({ schema: { example: { questionId: 'question-uuid' } } })
  addBookmark(
    @CurrentUser('id') userId: string,
    @Body('questionId') questionId: string,
  ) {
    return this.bookmarksService.addBookmark(userId, questionId);
  }

  @Delete(':questionId')
  @ApiOperation({ summary: 'Remove a bookmark' })
  @ApiParam({ name: 'questionId', description: 'Question ID' })
  removeBookmark(
    @CurrentUser('id') userId: string,
    @Param('questionId') questionId: string,
  ) {
    return this.bookmarksService.removeBookmark(userId, questionId);
  }
}
