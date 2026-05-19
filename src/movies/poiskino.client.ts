import { Inject, Injectable, Logger } from '@nestjs/common';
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

export interface ExternalGenre {
  name?: string | null;
  slug?: string | null;
}

@Injectable()
export class PoiskinoClient {
  private readonly logger = new Logger(PoiskinoClient.name);

  constructor(
    @Inject(poiskinoConfig.KEY)
    private readonly config: ConfigType<typeof poiskinoConfig>,
  ) {}

  async searchMovies(criteria: MovieSearchCriteria): Promise<ExternalMovie[]> {
    if (!this.config.apiKey) {
      return [];
    }

    const url = new URL('/v1.5/movie', this.config.baseUrl);
    url.searchParams.set('limit', '10');
    url.searchParams.append('selectFields', 'id');
    url.searchParams.append('selectFields', 'name');
    url.searchParams.append('selectFields', 'enName');
    url.searchParams.append('selectFields', 'alternativeName');
    url.searchParams.append('selectFields', 'description');
    url.searchParams.append('selectFields', 'poster');
    url.searchParams.append('selectFields', 'rating');
    url.searchParams.append('selectFields', 'year');
    url.searchParams.append('selectFields', 'movieLength');
    url.searchParams.append('selectFields', 'genres');
    url.searchParams.append('notNullFields', 'id');
    url.searchParams.append('notNullFields', 'name');
    url.searchParams.append('type', 'movie');
    url.searchParams.append('type', 'cartoon');

    if (criteria.genres.length > 0) {
      for (const genre of criteria.genres) {
        url.searchParams.append('genres.name', genre);
      }
    }
    if (criteria.minRating !== undefined) {
      url.searchParams.set('rating.kp', `${criteria.minRating}-10`);
    }
    if (criteria.releaseYearFrom || criteria.releaseYearTo) {
      const from = criteria.releaseYearFrom ?? 1888;
      const to = criteria.releaseYearTo ?? new Date().getFullYear();
      url.searchParams.set('year', `${from}-${to}`);
    }

    const response = await fetch(url, {
      headers: {
        'X-API-KEY': this.config.apiKey,
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      this.logger.warn({
        message: 'Poiskino request failed',
        status: response.status,
        url: url.toString(),
      });
      return [];
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      this.logger.warn({
        message: 'Poiskino returned non-JSON response',
        contentType,
        url: url.toString(),
      });
      return [];
    }

    const payload = (await response.json()) as
      | { docs?: ExternalMovie[] }
      | ExternalMovie[];
    return Array.isArray(payload) ? payload : payload.docs ?? [];
  }

  async getGenres(): Promise<ExternalGenre[]> {
    if (!this.config.apiKey) {
      return [];
    }

    const url = new URL(
      '/v1/movie/possible-values-by-field',
      this.config.baseUrl,
    );
    url.searchParams.set('field', 'genres.name');

    const response = await fetch(url, {
      headers: {
        'X-API-KEY': this.config.apiKey,
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      this.logger.warn({
        message: 'Poiskino genres request failed',
        status: response.status,
        url: url.toString(),
      });
      return [];
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      this.logger.warn({
        message: 'Poiskino genres returned non-JSON response',
        contentType,
        url: url.toString(),
      });
      return [];
    }

    const payload = (await response.json()) as ExternalGenre[];
    return Array.isArray(payload) ? payload : [];
  }
}
