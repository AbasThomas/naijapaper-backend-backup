import { IsOptional, IsString, IsEnum, IsDateString, IsArray } from 'class-validator';
import { ExamType, Language } from '@prisma/client';

export class UpdateUserDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() school?: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsEnum(ExamType) examTarget?: ExamType;
  @IsOptional() @IsDateString() examDate?: string;
  @IsOptional() @IsEnum(Language) languagePref?: Language;
}

export class SetSubjectsDto {
  @IsArray() @IsString({ each: true }) subjectIds: string[];
}

export class UpdateFcmTokenDto {
  @IsString() fcmToken: string;
}
