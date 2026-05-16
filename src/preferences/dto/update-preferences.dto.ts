import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class UpdatePreferencesDto {
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  genres: string[] = [];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  minRating?: number;

  @IsOptional()
  @IsInt()
  @Min(1888)
  releaseYearFrom?: number;

  @IsOptional()
  @IsInt()
  @Max(2100)
  releaseYearTo?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  maxDurationMinutes?: number;
}
