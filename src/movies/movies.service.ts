import { Injectable, NotFoundException, NotImplementedException } from '@nestjs/common';
import { Movie } from '@prisma/client';
import { MovieCard } from '../common/types/movie-card.type';
import { ParticipantContext } from '../common/types/participant-context.type';
import { SessionsService } from '../sessions/sessions.service';
import { MoviesRepository } from './movies.repository';
import { TmdbClient, TmdbGenre } from './tmdb.client';

export interface MovieGenre {
  id: number;
  name: string;
}

export interface MovieGenresResponse {
  genres: MovieGenre[];
}

const GENRES_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const EMPTY_GENRES_CACHE_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class MoviesService {
  private genresCache?: {
    expiresAt: number;
    response: MovieGenresResponse;
  };

  constructor(
    private readonly moviesRepository: MoviesRepository,
    private readonly tmdbClient: TmdbClient,
    private readonly sessionsService: SessionsService,
  ) {}

  async getNextMovie(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<MovieCard | null> {
    await this.sessionsService.ensureSelectionReady(sessionId, participant);
    throw new NotImplementedException(
      'Movie loading is not implemented for TMDB yet',
    );
  }

  async ensureMovieExists(movieId: string): Promise<Movie> {
    const movie = await this.moviesRepository.findById(movieId);
    if (!movie) {
      throw new NotFoundException('Movie not found');
    }

    return movie;
  }

  async getGenres(): Promise<MovieGenresResponse> {
    const now = Date.now();
    if (this.genresCache && this.genresCache.expiresAt > now) {
      return this.genresCache.response;
    }

    const genres = await this.tmdbClient.getGenres();
    const response = {
      genres: this.normalizeGenres(genres),
    };

    this.genresCache = {
      expiresAt:
        now +
        (response.genres.length > 0
          ? GENRES_CACHE_TTL_MS
          : EMPTY_GENRES_CACHE_TTL_MS),
      response,
    };

    return response;
  }

  toCard(movie: Movie): MovieCard {
    return {
      id: movie.id,
      poiskinoId: movie.poiskinoId,
      title: movie.title,
      originalTitle: movie.originalTitle,
      description: movie.description,
      posterUrl: movie.posterUrl,
      rating: movie.rating,
      releaseYear: movie.releaseYear,
      durationMinutes: movie.durationMinutes,
      genres: movie.genres,
    };
  }

  private normalizeGenres(genres: TmdbGenre[]): MovieGenre[] {
    const byId = new Map<number, MovieGenre>();

    for (const genre of genres) {
      const id = genre.id;
      const name = genre.name?.trim();
      if (!id || !name || byId.has(id)) {
        continue;
      }

      byId.set(id, { id, name });
    }

    return [...byId.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }
}
