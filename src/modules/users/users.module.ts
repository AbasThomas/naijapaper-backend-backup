import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { R2UploadService } from '../../common/services/r2-upload.service';

@Module({
  controllers: [UsersController],
  providers: [UsersService, R2UploadService],
  exports: [UsersService],
})
export class UsersModule {}
