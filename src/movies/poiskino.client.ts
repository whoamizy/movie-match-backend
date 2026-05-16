import { Inject, Injectable } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { poiskinoConfig } from '../config/poiskino.config';
import { MovieSearchCriteria } from './types/movie-search-criteria.type';

export interface ExternalMovie {
  id?: string | number;
  kinopoiskId?: string | number;
  name?: string;
  nameRu?: string;
  title?: string;
  alternativeName?: string;
  originalName?: string;
  description?: string;
  poster?: { url?: string; previewUrl?: string };
  posterUrl?: string;
  rating?: { kp?: number; imdb?: number };
  ratingKinopoisk?: number;
  year?: number;
  movieLength?: number;
  genres?: Array<{ name?: string } | string>;
}

@Injectable()
export class PoiskinoClient {
  constructor(
    @Inject(poiskinoConfig.KEY)
    private readonly config: ConfigType<typeof poiskinoConfig>,
  ) {}

  async searchMovies(criteria: MovieSearchCriteria): Promise<ExternalMovie[]> {
    if (!this.config.apiKey) {
      return [];
    }

    const url = new URL('/movie', this.config.baseUrl);
    url.searchParams.set('limit', '20');

    if (criteria.genres.length > 0) {
      url.searchParams.set('genres', criteria.genres.join(','));
    }
    if (criteria.minRating !== undefined) {
      url.searchParams.set('rating.kp', `${criteria.minRating}-10`);
    }
    if (criteria.releaseYearFrom || criteria.releaseYearTo) {
      const from = criteria.releaseYearFrom ?? 1888;
      const to = criteria.releaseYearTo ?? new Date().getFullYear();
      url.searchParams.set('year', `${from}-${to}`);
    }
    if (criteria.maxDurationMinutes !== undefined) {
      url.searchParams.set('movieLength', `1-${criteria.maxDurationMinutes}`);
    }

    const response = await fetch(url, {
      headers: {
        'X-API-KEY': this.config.apiKey,
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      return [];
    }

    const payload = (await response.json()) as { docs?: ExternalMovie[] } | ExternalMovie[];
    return Array.isArray(payload) ? payload : payload.docs ?? [];
  }
}
