import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class UpdatePreferencesDto {
  @IsArray()
  @ArrayMaxSize(12)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Type(() => Number)
  genreIds: number[] = [];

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
}
