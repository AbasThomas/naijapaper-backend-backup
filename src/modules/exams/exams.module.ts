import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ExamsController } from './exams.controller';
import { ExamsService } from './exams.service';
import { GamificationModule } from '../gamification/gamification.module';

@Module({
  imports: [
    BullModule.registerQueue({ name: 'ai-proctor' }),
    BullModule.registerQueue({ name: 'study-plan' }),
    GamificationModule,
  ],
  controllers: [ExamsController],
  providers: [ExamsService],
  exports: [ExamsService],
})
export class ExamsModule {}
