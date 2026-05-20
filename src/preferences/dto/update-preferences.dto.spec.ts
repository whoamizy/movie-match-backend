import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdatePreferencesDto } from './update-preferences.dto';

describe('UpdatePreferencesDto', () => {
  it('accepts genre ids', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genreIds: [18, 35],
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
});
