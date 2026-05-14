import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiParam } from '@nestjs/swagger';
import { SubjectsService } from './subjects.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Subjects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('subjects')
export class SubjectsController {
  constructor(private subjectsService: SubjectsService) {}

  @Get()
  @ApiOperation({ summary: 'All subjects with exam type tags, question count, download size and version hash for offline bundles' })
  findAll() {
    return this.subjectsService.findAll();
  }

  @Get(':id/bundle')
  @ApiOperation({ summary: 'Get offline bundle metadata for a subject — returns download URL for ZIP of questions + notes' })
  @ApiParam({ name: 'id', description: 'Subject ID' })
  getBundle(@Param('id') id: string) {
    return this.subjectsService.getBundle(id);
  }
}
