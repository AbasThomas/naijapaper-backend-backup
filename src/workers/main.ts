import { NestFactory } from '@nestjs/core';
import { WorkersModule } from './workers.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(WorkersModule);
  const logger = new Logger('Workers');
  logger.log('🔧 NaijaPaper Workers started');
  // Workers don't need HTTP — they listen to Bull queues
}

bootstrap();
