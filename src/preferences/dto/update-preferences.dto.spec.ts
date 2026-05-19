import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdatePreferencesDto } from './update-preferences.dto';

describe('UpdatePreferencesDto', () => {
  it('accepts genre objects', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genres: [{ name: 'драма', slug: 'drama' }],
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects genre strings', async () => {
    const dto = plainToInstance(UpdatePreferencesDto, {
      genres: ['драма'],
    });

    await expect(validate(dto)).resolves.not.toHaveLength(0);
  });
});
