import { registerAs } from '@nestjs/config';

export const tmdbConfig = registerAs('tmdb', () => ({
  baseUrl: process.env.TMDB_API_BASE_URL ?? 'https://api.themoviedb.org',
  accessToken: process.env.TMDB_ACCESS_TOKEN ?? '',
  language: process.env.TMDB_LANGUAGE ?? 'ru-RU',
}));
