import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TrackerController } from './tracker.controller';
import { TrackerService } from './tracker.service';

@Module({
  imports: [BullModule.registerQueue({ name: 'notification' })],
  controllers: [TrackerController],
  providers: [TrackerService],
  exports: [TrackerService],
})
export class TrackerModule {}
