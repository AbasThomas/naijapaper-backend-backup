import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { R2UploadService } from '../../common/services/r2-upload.service';

@Module({
  controllers: [ReportsController],
  providers: [ReportsService, R2UploadService],
})
export class ReportsModule {}
