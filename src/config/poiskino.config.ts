import { registerAs } from '@nestjs/config';

export const poiskinoConfig = registerAs('poiskino', () => ({
  baseUrl: process.env.POISKINO_API_BASE_URL ?? 'https://api.poiskkino.dev',
  apiKey: process.env.POISKINO_API_KEY ?? '',
}));
