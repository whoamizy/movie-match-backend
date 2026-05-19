import { Injectable, NotFoundException } from '@nestjs/common';
import { Movie, Prisma } from '@prisma/client';
import { MovieCard } from '../common/types/movie-card.type';
import { ParticipantContext } from '../common/types/participant-context.type';
import { PreferencesRepository } from '../preferences/preferences.repository';
import { SessionsService } from '../sessions/sessions.service';
import { ExternalGenre, ExternalMovie, PoiskinoClient } from './poiskino.client';
import { MoviesRepository } from './movies.repository';
import { MovieSearchCriteria } from './types/movie-search-criteria.type';

export interface MovieGenre {
  name: string;
  slug: string | null;
}

export interface MovieGenresResponse {
  genres: MovieGenre[];
}

@Injectable()
export class MoviesService {
  constructor(
    private readonly moviesRepository: MoviesRepository,
    private readonly preferencesRepository: PreferencesRepository,
    private readonly poiskinoClient: PoiskinoClient,
    private readonly sessionsService: SessionsService,
  ) {}

  async getNextMovie(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<MovieCard | null> {
    await this.sessionsService.ensureParticipantInSession(
      sessionId,
      participant,
    );
    const criteria = await this.buildCriteria(sessionId);
    const cached = await this.moviesRepository.findNextForParticipant(
      sessionId,
      participant.id,
      criteria,
    );

    if (cached) {
      return this.toCard(cached);
    }

    const externalMovies = await this.poiskinoClient.searchMovies(criteria);
    for (const externalMovie of externalMovies) {
      const movie = await this.moviesRepository.upsertFromExternal(
        this.normalizeExternalMovie(externalMovie),
      );
      const next = await this.moviesRepository.findNextForParticipant(
        sessionId,
        participant.id,
        criteria,
      );
      if (next?.id === movie.id || next) {
        return this.toCard(next ?? movie);
      }
    }

    return null;
  }

  async ensureMovieExists(movieId: string): Promise<Movie> {
    const movie = await this.moviesRepository.findById(movieId);
    if (!movie) {
      throw new NotFoundException('Movie not found');
    }

    return movie;
  }

  async getGenres(): Promise<MovieGenresResponse> {
    const genres = await this.poiskinoClient.getGenres();

    return {
      genres: this.normalizeGenres(genres),
    };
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

  private async buildCriteria(sessionId: string): Promise<MovieSearchCriteria> {
    const preferences = await this.preferencesRepository.findBySession(sessionId);
    const genres = [...new Set(preferences.flatMap((item) => item.genres))];
    const minRatingValues = preferences
      .map((item) => item.minRating)
      .filter((value): value is number => value !== null);
    return {
      genres,
      minRating:
        minRatingValues.length > 0 ? Math.max(...minRatingValues) : undefined,
      releaseYearFrom: this.maxDefined(
        preferences.map((item) => item.releaseYearFrom),
      ),
      releaseYearTo: this.minDefined(
        preferences.map((item) => item.releaseYearTo),
      ),
    };
  }

  private normalizeExternalMovie(movie: ExternalMovie) {
    const poiskinoId = String(movie.id ?? movie.kinopoiskId);
    const title = movie.nameRu ?? movie.name ?? movie.title ?? 'Untitled movie';
    const rating = movie.rating?.kp ?? movie.ratingKinopoisk ?? movie.rating?.imdb;
    const genres =
      movie.genres?.map((genre) =>
        typeof genre === 'string' ? genre : genre.name,
      ) ?? [];

    return {
      poiskinoId,
      title,
      originalTitle: movie.originalName ?? movie.alternativeName ?? null,
      description: movie.description ?? null,
      posterUrl: movie.poster?.url ?? movie.posterUrl ?? null,
      rating: rating ?? null,
      releaseYear: movie.year ?? null,
      durationMinutes: movie.movieLength ?? null,
      genres: genres.filter((genre): genre is string => Boolean(genre)),
      payload: JSON.parse(JSON.stringify(movie)) as Prisma.InputJsonValue,
    };
  }

  private normalizeGenres(genres: ExternalGenre[]): MovieGenre[] {
    const byName = new Map<string, MovieGenre>();

    for (const genre of genres) {
      const name = genre.name?.trim();
      if (!name || byName.has(name)) {
        continue;
      }

      const slug = genre.slug?.trim() || null;
      byName.set(name, { name, slug });
    }

    return [...byName.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  private maxDefined(values: Array<number | null>): number | undefined {
    const defined = values.filter((value): value is number => value !== null);
    return defined.length > 0 ? Math.max(...defined) : undefined;
  }

  private minDefined(values: Array<number | null>): number | undefined {
    const defined = values.filter((value): value is number => value !== null);
    return defined.length > 0 ? Math.min(...defined) : undefined;
  }
}
