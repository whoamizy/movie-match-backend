import { Injectable, NotFoundException } from '@nestjs/common';
import { Movie, Prisma } from '@prisma/client';
import { MovieCard } from '../common/types/movie-card.type';
import { ParticipantContext } from '../common/types/participant-context.type';
import { PreferencesRepository } from '../preferences/preferences.repository';
import { SessionsService } from '../sessions/sessions.service';
import { MoviesRepository } from './movies.repository';
import { MovieSearchCriteria } from './types/movie-search-criteria.type';
import { TmdbClient, TmdbGenre, TmdbMovie } from './tmdb.client';

export interface MovieGenre {
  id: number;
  name: string;
}

export interface MovieGenresResponse {
  genres: MovieGenre[];
}

const GENRES_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const EMPTY_GENRES_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_TMDB_DISCOVER_PAGE = 500;
const TMDB_POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w500';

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
    private readonly preferencesRepository: PreferencesRepository,
  ) {}

  async getNextMovie(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<MovieCard | null> {
    await this.sessionsService.ensureSelectionReady(sessionId, participant);

    const cursor = await this.moviesRepository.findCurrentCursor(
      sessionId,
      participant.id,
    );
    if (cursor?.currentMovie) {
      const isSwiped = await this.moviesRepository.hasParticipantSwipedMovie(
        sessionId,
        participant.id,
        cursor.currentMovie.id,
      );
      if (!isSwiped) {
        return this.toCard(cursor.currentMovie);
      }
    }

    const criteria = await this.buildSharedCriteria(sessionId);
    if (!criteria) {
      return null;
    }

    let page = Math.min(
      Math.max(cursor?.tmdbPage ?? 1, 1),
      MAX_TMDB_DISCOVER_PAGE,
    );

    while (page <= MAX_TMDB_DISCOVER_PAGE) {
      const cachedMovie = await this.moviesRepository.findNextForParticipant(
        sessionId,
        participant.id,
        criteria,
      );
      if (cachedMovie) {
        await this.moviesRepository.assignCurrentMovie({
          sessionId,
          participantId: participant.id,
          movieId: cachedMovie.id,
          tmdbPage: page,
        });
        return this.toCard(cachedMovie);
      }

      const response = await this.tmdbClient.discoverMovies(criteria, page);
      const genreNameById = await this.getGenreNameById();
      for (const movie of response.movies) {
        const normalized = this.normalizeTmdbMovie(movie, genreNameById);
        if (normalized) {
          await this.moviesRepository.upsertFromExternal(normalized);
        }
      }

      const fetchedMovie = await this.moviesRepository.findNextForParticipant(
        sessionId,
        participant.id,
        criteria,
      );
      if (fetchedMovie) {
        await this.moviesRepository.assignCurrentMovie({
          sessionId,
          participantId: participant.id,
          movieId: fetchedMovie.id,
          tmdbPage: page,
        });
        return this.toCard(fetchedMovie);
      }

      const totalPages = Math.min(
        response.totalPages,
        MAX_TMDB_DISCOVER_PAGE,
      );
      if (totalPages === 0 || page >= totalPages) {
        await this.moviesRepository.advanceCursor({
          sessionId,
          participantId: participant.id,
          tmdbPage: page,
        });
        return null;
      }

      page += 1;
      await this.moviesRepository.advanceCursor({
        sessionId,
        participantId: participant.id,
        tmdbPage: page,
      });
    }

    return null;
  }

  async clearCurrentMovie(
    sessionId: string,
    participantId: string,
  ): Promise<void> {
    await this.moviesRepository.clearCurrentMovie(sessionId, participantId);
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

  private async buildSharedCriteria(
    sessionId: string,
  ): Promise<MovieSearchCriteria | null> {
    const preferences =
      await this.preferencesRepository.findActiveBySession(sessionId);
    if (preferences.length === 0) {
      return null;
    }

    const releaseYearFrom = this.maxDefined(
      preferences.map((preference) => preference.releaseYearFrom),
    );
    const releaseYearTo = this.minDefined(
      preferences.map((preference) => preference.releaseYearTo),
    );
    if (
      releaseYearFrom !== undefined &&
      releaseYearTo !== undefined &&
      releaseYearFrom > releaseYearTo
    ) {
      return null;
    }

    return {
      genreIds: [
        ...new Set(
          preferences.flatMap((preference) => preference.genreIds),
        ),
      ].sort((a, b) => a - b),
      minRating: this.maxDefined(
        preferences.map((preference) => preference.minRating),
      ),
      releaseYearFrom,
      releaseYearTo,
    };
  }

  private normalizeTmdbMovie(
    movie: TmdbMovie,
    genreNameById: Map<number, string>,
  ):
    | {
        poiskinoId: string;
        title: string;
        originalTitle?: string | null;
        description?: string | null;
        posterUrl?: string | null;
        rating?: number | null;
        releaseYear?: number | null;
        durationMinutes?: number | null;
        genreIds: number[];
        genres: string[];
        payload: Prisma.InputJsonValue;
      }
    | null {
    if (!movie.id || !movie.title?.trim()) {
      return null;
    }

    return {
      poiskinoId: String(movie.id),
      title: movie.title.trim(),
      originalTitle: movie.original_title?.trim() || null,
      description: movie.overview?.trim() || null,
      posterUrl: movie.poster_path
        ? `${TMDB_POSTER_BASE_URL}${movie.poster_path}`
        : null,
      rating: movie.vote_average ?? null,
      releaseYear: this.extractReleaseYear(movie.release_date),
      durationMinutes: null,
      genreIds: Array.isArray(movie.genre_ids) ? movie.genre_ids : [],
      genres: Array.isArray(movie.genre_ids)
        ? movie.genre_ids.map((genreId) => {
            return genreNameById.get(genreId) ?? String(genreId);
          })
        : [],
      payload: movie as unknown as Prisma.InputJsonObject,
    };
  }

  private async getGenreNameById(): Promise<Map<number, string>> {
    const response = await this.getGenres();
    return new Map(response.genres.map((genre) => [genre.id, genre.name]));
  }

  private extractReleaseYear(releaseDate?: string | null): number | null {
    const year = releaseDate?.slice(0, 4);
    if (!year || !/^\d{4}$/.test(year)) {
      return null;
    }

    return Number(year);
  }

  private maxDefined(values: Array<number | null | undefined>): number | undefined {
    const definedValues = values.filter((value): value is number => {
      return value !== null && value !== undefined;
    });

    return definedValues.length > 0 ? Math.max(...definedValues) : undefined;
  }

  private minDefined(values: Array<number | null | undefined>): number | undefined {
    const definedValues = values.filter((value): value is number => {
      return value !== null && value !== undefined;
    });

    return definedValues.length > 0 ? Math.min(...definedValues) : undefined;
  }
}
