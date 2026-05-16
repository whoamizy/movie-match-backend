import { IsOptional, IsString, MaxLength } from 'class-validator';

export class JoinSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  nickname?: string;
}
