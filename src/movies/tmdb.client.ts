import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { tmdbConfig } from '../config/tmdb.config';

export interface TmdbGenre {
  id?: number | null;
  name?: string | null;
}

export interface TmdbMovie {
  id?: number | null;
  title?: string | null;
  original_title?: string | null;
  overview?: string | null;
  poster_path?: string | null;
  vote_average?: number | null;
  release_date?: string | null;
  genre_ids?: number[] | null;
}

export interface TmdbDiscoverMovieCriteria {
  genreIds: number[];
  minRating?: number;
  releaseYearFrom?: number;
  releaseYearTo?: number;
}

export interface TmdbDiscoverMoviesResponse {
  page: number;
  totalPages: number;
  movies: TmdbMovie[];
}

export interface TmdbPosterResponse {
  contentType: string;
  bytes: Uint8Array;
}

@Injectable()
export class TmdbClient {
  private readonly logger = new Logger(TmdbClient.name);

  constructor(
    @Inject(tmdbConfig.KEY)
    private readonly config: ConfigType<typeof tmdbConfig>,
  ) {}

  async getGenres(): Promise<TmdbGenre[]> {
    if (!this.config.accessToken) {
      return [];
    }

    const url = new URL('/3/genre/movie/list', this.config.baseUrl);
    url.searchParams.set('language', this.config.language);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${this.config.accessToken}`,
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      this.logger.warn({
        message: 'TMDB genres request failed',
        status: response.status,
        url: url.toString(),
      });
      return [];
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      this.logger.warn({
        message: 'TMDB genres returned non-JSON response',
        contentType,
        url: url.toString(),
      });
      return [];
    }

    const payload = (await response.json()) as { genres?: TmdbGenre[] };
    return Array.isArray(payload.genres) ? payload.genres : [];
  }

  async discoverMovies(
    criteria: TmdbDiscoverMovieCriteria,
    page: number,
  ): Promise<TmdbDiscoverMoviesResponse> {
    if (!this.config.accessToken) {
      return { page, totalPages: 0, movies: [] };
    }

    const url = new URL('/3/discover/movie', this.config.baseUrl);
    url.searchParams.set('language', this.config.language);
    url.searchParams.set('region', 'RU');
    url.searchParams.set('page', String(page));
    url.searchParams.set('include_adult', 'false');
    url.searchParams.set('sort_by', 'popularity.desc');

    if (criteria.genreIds.length > 0) {
      url.searchParams.set('with_genres', criteria.genreIds.join('|'));
    }

    if (criteria.minRating !== undefined) {
      url.searchParams.set('vote_average.gte', String(criteria.minRating));
    }

    if (criteria.releaseYearFrom !== undefined) {
      url.searchParams.set(
        'primary_release_date.gte',
        `${criteria.releaseYearFrom}-01-01`,
      );
    }

    if (criteria.releaseYearTo !== undefined) {
      url.searchParams.set(
        'primary_release_date.lte',
        `${criteria.releaseYearTo}-12-31`,
      );
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${this.config.accessToken}`,
        accept: 'application/json',
      },
    });

    if (!response.ok) {
      this.logger.warn({
        message: 'TMDB discover request failed',
        status: response.status,
        url: url.toString(),
      });
      return { page, totalPages: 0, movies: [] };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      this.logger.warn({
        message: 'TMDB discover returned non-JSON response',
        contentType,
        url: url.toString(),
      });
      return { page, totalPages: 0, movies: [] };
    }

    const payload = (await response.json()) as {
      page?: number;
      total_pages?: number;
      results?: TmdbMovie[];
    };

    return {
      page: payload.page ?? page,
      totalPages: payload.total_pages ?? 0,
      movies: Array.isArray(payload.results) ? payload.results : [],
    };
  }

  async getPoster(url: URL): Promise<TmdbPosterResponse | null> {
    const response = await fetch(url);
    const contentType = response.headers.get('content-type') ?? '';

    if (!response.ok || !contentType.toLowerCase().startsWith('image/')) {
      this.logger.warn({
        message: 'TMDB poster request failed',
        status: response.status,
        contentType,
        url: url.toString(),
      });
      return null;
    }

    return {
      contentType,
      bytes: new Uint8Array(await response.arrayBuffer()),
    };
  }
}
