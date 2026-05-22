import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdatePreferencesDto } from './update-preferences.dto';

describe('UpdatePreferencesDto', () => {
  it('accepts genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18, 35],
      excludedGenreIds: [27],
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects the old genre objects payload', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genres: [{ name: 'драма', slug: 'drama' }],
    });

    await expect(
      validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).resolves.not.toHaveLength(0);
  });

  it('rejects non-integer genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18, 1.5],
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects too many excluded genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18],
      excludedGenreIds: [12, 27, 35, 53],
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects excluded genre ids that overlap with preferred genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18, 35],
      excludedGenreIds: [35],
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });

  it('rejects releaseYearTo from the old preferences payload', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18],
      releaseYearFrom: 2000,
      releaseYearTo: 2020,
    });

    await expect(
      validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).resolves.not.toHaveLength(0);
  });
});
