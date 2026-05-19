import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class GenrePreferenceDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  slug!: string | null;
}

export class UpdatePreferencesDto {
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => GenrePreferenceDto)
  genres: GenrePreferenceDto[] = [];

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
