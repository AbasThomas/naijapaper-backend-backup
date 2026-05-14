import { Controller, Get, Patch, Post, Delete, Body, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiBody, ApiResponse } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateUserDto, SetSubjectsDto, UpdateFcmTokenDto } from './dto/update-user.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile with subscription status and AI quota' })
  getMe(@CurrentUser('id') userId: string) {
    return this.usersService.getMe(userId);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update profile — name, school, state, exam target, exam date, language' })
  @ApiBody({ schema: { example: { name: 'Chidi Okeke', school: 'UNILAG', state: 'Lagos', examTarget: 'WAEC', examDate: '2026-05-15T00:00:00Z', languagePref: 'ENGLISH' } } })
  updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateUserDto) {
    return this.usersService.updateMe(userId, dto);
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Permanently delete account and all associated data' })
  deleteMe(@CurrentUser('id') userId: string) {
    return this.usersService.deleteMe(userId);
  }

  @Post('me/avatar')
  @ApiOperation({ summary: 'Save avatar URL after uploading directly to R2 (use /me/avatar/presign first)' })
  @ApiBody({ schema: { example: { avatarUrl: 'https://r2.naijapaper.com/avatars/uuid.jpg' } } })
  uploadAvatar(@CurrentUser('id') userId: string, @Body('avatarUrl') avatarUrl: string) {
    return this.usersService.uploadAvatar(userId, avatarUrl);
  }

  @Post('me/avatar/presign')
  @ApiOperation({ summary: 'Get a presigned R2 upload URL for avatar — upload directly from Flutter, then call /me/avatar' })
  @ApiBody({ schema: { example: { mimeType: 'image/jpeg' } } })
  getAvatarUploadUrl(@CurrentUser('id') userId: string, @Body('mimeType') mimeType = 'image/jpeg') {
    return this.usersService.getAvatarPresignedUrl(userId, mimeType);
  }

  @Post('me/fcm-token')
  @ApiOperation({ summary: 'Register or update FCM push notification token' })
  @ApiBody({ schema: { example: { fcmToken: 'fcm-device-token-here' } } })
  updateFcmToken(@CurrentUser('id') userId: string, @Body() dto: UpdateFcmTokenDto) {
    return this.usersService.updateFcmToken(userId, dto.fcmToken);
  }

  @Post('me/subjects')
  @ApiOperation({ summary: 'Set selected subjects (replaces existing selection, max 5 for free tier)' })
  @ApiBody({ schema: { example: { subjectIds: ['uuid1', 'uuid2', 'uuid3'] } } })
  setSubjects(@CurrentUser('id') userId: string, @Body() dto: SetSubjectsDto) {
    return this.usersService.setSubjects(userId, dto.subjectIds);
  }

  @Get('me/ai-quota')
  @ApiOperation({ summary: 'Get daily AI query usage — used: X, limit: Y, remaining: Z' })
  getAiQuota(@CurrentUser() user: any) {
    return this.usersService.getAiQuota(user.id, user.subscriptionStatus);
  }
}
