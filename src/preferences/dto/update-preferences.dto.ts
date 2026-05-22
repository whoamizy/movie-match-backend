import {
  ArrayMaxSize,
  registerDecorator,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { Type } from 'class-transformer';

function HasNoPreferredGenreOverlap(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (object, propertyName) => {
    registerDecorator({
      name: 'hasNoPreferredGenreOverlap',
      target: object.constructor,
      propertyName: String(propertyName),
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          if (!Array.isArray(value)) {
            return true;
          }

          const dto = args.object as UpdatePreferencesDto;
          const preferredGenreIds = new Set(dto.genreIds ?? []);

          const excludedGenreIds = value as number[];

          return excludedGenreIds.every(
            (genreId) => !preferredGenreIds.has(genreId),
          );
        },
      },
    });
  };
}

export class UpdatePreferencesDto {
  @IsArray()
  @ArrayMaxSize(12)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Type(() => Number)
  genreIds: number[] = [];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Type(() => Number)
  @HasNoPreferredGenreOverlap({
    message: 'excludedGenreIds must not contain genreIds',
  })
  excludedGenreIds: number[] = [];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10)
  minRating?: number;

  @IsOptional()
  @IsInt()
  @Min(1888)
  releaseYearFrom?: number;
}
