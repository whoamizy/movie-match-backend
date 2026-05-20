import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { tmdbConfig } from '../config/tmdb.config';

export interface TmdbGenre {
  id?: number | null;
  name?: string | null;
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
}
