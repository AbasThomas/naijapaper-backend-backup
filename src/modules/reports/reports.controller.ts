import { Controller, Post, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reports')
export class ReportsController {
  constructor(private reportsService: ReportsService) {}

  @Post('generate')
  @ApiOperation({ summary: 'Generate PDF progress report — Puppeteer renders HTML → uploads to R2 → returns download URL' })
  @ApiResponse({ status: 201, schema: { example: { pdfUrl: 'https://r2.naijapaper.com/reports/uuid.pdf' } } })
  generateReport(@CurrentUser('id') userId: string) {
    return this.reportsService.generateProgressReport(userId);
  }
}
