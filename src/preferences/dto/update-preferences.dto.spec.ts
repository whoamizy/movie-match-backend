import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdatePreferencesDto } from './update-preferences.dto';

describe('UpdatePreferencesDto', () => {
  it('accepts genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18, 35],
      excludedGenreIds: [27],
      minRating: 7,
      releaseYearFrom: 2000,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects the old genre objects payload', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [],
      excludedGenreIds: [],
      genres: [{ name: 'драма', slug: 'drama' }],
      minRating: 7,
      releaseYearFrom: 2000,
    });

    await expect(
      validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).resolves.not.toHaveLength(0);
  });

  it('rejects non-integer genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18, 1.5],
      excludedGenreIds: [],
      minRating: 7,
      releaseYearFrom: 2000,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects too many excluded genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18],
      excludedGenreIds: [12, 27, 35, 53],
      minRating: 7,
      releaseYearFrom: 2000,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects excluded genre ids that overlap with preferred genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18, 35],
      excludedGenreIds: [35],
      minRating: 7,
      releaseYearFrom: 2000,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects releaseYearTo from the old preferences payload', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18],
      excludedGenreIds: [],
      minRating: 7,
      releaseYearFrom: 2000,
      releaseYearTo: 2020,
    });

    await expect(
      validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).resolves.not.toHaveLength(0);
  });

  it('requires releaseYearFrom', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18],
      excludedGenreIds: [],
      minRating: 7,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('requires minRating', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18],
      excludedGenreIds: [],
      releaseYearFrom: 2000,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('requires genreIds', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      excludedGenreIds: [],
      minRating: 7,
      releaseYearFrom: 2000,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('requires excludedGenreIds', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [],
      minRating: 7,
      releaseYearFrom: 2000,
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
