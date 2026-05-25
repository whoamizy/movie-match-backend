import { Injectable, NotFoundException } from '@nestjs/common';
import { Movie, Prisma, SessionPreference } from '@prisma/client';
import { MovieCard } from '../common/types/movie-card.type';
import { ParticipantContext } from '../common/types/participant-context.type';
import { PreferencesRepository } from '../preferences/preferences.repository';
import { SessionsService } from '../sessions/sessions.service';
import { MoviesRepository } from './movies.repository';
import { hasRussianTitle } from './movie-title.util';
import {
  TmdbClient,
  TmdbGenre,
  TmdbMovie,
  TmdbPosterResponse,
} from './tmdb.client';

export interface MovieGenre {
  id: number;
  name: string;
}

export interface MovieGenresResponse {
  genres: MovieGenre[];
}

export interface NextMovieResponse {
  movie: MovieCard | null;
}

const GENRES_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_TMDB_DISCOVER_PAGE = 500;
const TMDB_POSTER_BASE_URL = 'https://image.tmdb.org/t/p/w500';
const ROOM_DECK_TARGET_SIZE = 300;
const ROOM_DECK_CANDIDATE_POOL_LIMIT = 1000;
const MAX_TMDB_DECK_PREFILL_PAGES = 15;

@Injectable()
export class MoviesService {
  private genresCache?: {
    expiresAt: number;
    response: MovieGenresResponse;
  };
  private genresRequest?: Promise<MovieGenresResponse>;

  constructor(
    private readonly moviesRepository: MoviesRepository,
    private readonly tmdbClient: TmdbClient,
    private readonly sessionsService: SessionsService,
    private readonly preferencesRepository: PreferencesRepository,
  ) {}

  async getNextMovie(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<NextMovieResponse> {
    await this.sessionsService.ensureSelectionReady(sessionId, participant);

    const cursor = await this.moviesRepository.findCurrentCursor(
      sessionId,
      participant.id,
    );
    if (cursor?.currentMovie) {
      if (!hasRussianTitle(cursor.currentMovie.title)) {
        await this.clearCurrentMovie(sessionId, participant.id);
      } else {
        const isSwiped = await this.moviesRepository.hasParticipantSwipedMovie(
          sessionId,
          participant.id,
          cursor.currentMovie.id,
        );
        if (!isSwiped) {
          return { movie: this.toCard(cursor.currentMovie) };
        }
      }
    }

    let nextMovie = await this.moviesRepository.findNextDeckMovieForParticipant(
      sessionId,
      participant.id,
    );
    if (!nextMovie) {
      await this.ensureDeckForSession(sessionId);
      nextMovie = await this.moviesRepository.findNextDeckMovieForParticipant(
        sessionId,
        participant.id,
      );
    }
    if (!nextMovie) {
      return { movie: null };
    }

    await this.moviesRepository.assignCurrentMovie({
      sessionId,
      participantId: participant.id,
      movieId: nextMovie.id,
      tmdbPage: cursor?.tmdbPage ?? 1,
    });

    return { movie: this.toCard(nextMovie) };
  }

  async clearCurrentMovie(
    sessionId: string,
    participantId: string,
  ): Promise<void> {
    await this.moviesRepository.clearCurrentMovie(sessionId, participantId);
  }

  async ensureMovieExists(movieId: string): Promise<Movie> {
    const movie = await this.moviesRepository.findById(movieId);
    if (!movie || !hasRussianTitle(movie.title)) {
      throw new NotFoundException('Movie not found');
    }

    return movie;
  }

  async getGenres(): Promise<MovieGenresResponse> {
    if (this.genresCache && this.genresCache.expiresAt > Date.now()) {
      return this.genresCache.response;
    }

    if (this.genresRequest) {
      return this.genresRequest;
    }

    this.genresRequest = this.fetchGenres();
    try {
      return await this.genresRequest;
    } finally {
      this.genresRequest = undefined;
    }
  }

  async getPoster(movieId: string): Promise<TmdbPosterResponse> {
    const movie = await this.moviesRepository.findById(movieId);
    const posterUrl = this.getAllowedPosterUrl(movie?.posterUrl);
    if (!posterUrl) {
      throw new NotFoundException('Movie poster not found');
    }

    const poster = await this.tmdbClient.getPoster(posterUrl);
    if (!poster) {
      throw new NotFoundException('Movie poster not found');
    }

    return poster;
  }

  private async fetchGenres(): Promise<MovieGenresResponse> {
    const genres = await this.tmdbClient.getGenres();
    const response = {
      genres: this.normalizeGenres(genres),
    };

    if (response.genres.length === 0) {
      return this.genresCache?.response ?? response;
    }

    this.genresCache = {
      expiresAt: Date.now() + GENRES_CACHE_TTL_MS,
      response,
    };

    return response;
  }

  async ensureDeckForSession(sessionId: string): Promise<void> {
    const preferences =
      await this.preferencesRepository.findActiveBySession(sessionId);
    if (preferences.length === 0) {
      return;
    }

    const existingMovieIds = new Set(
      await this.moviesRepository.findDeckMovieIds(sessionId),
    );
    let candidates = await this.moviesRepository.findCandidatePool(
      sessionId,
      ROOM_DECK_CANDIDATE_POOL_LIMIT,
    );
    let rankedCandidates = this.buildRankedDeck(candidates, preferences);

    if (rankedCandidates.length < ROOM_DECK_TARGET_SIZE) {
      const fetchedMovies = await this.prefillMoviePool(sessionId, preferences);
      candidates = this.mergeCandidateMovies(
        candidates,
        fetchedMovies,
        existingMovieIds,
      );
      rankedCandidates = this.buildRankedDeck(candidates, preferences);
    }

    const deck = rankedCandidates.slice(0, ROOM_DECK_TARGET_SIZE);
    if (deck.length === 0) {
      return;
    }

    const firstRank = await this.moviesRepository.findNextDeckRank(sessionId);
    await this.moviesRepository.createDeckMovies(
      sessionId,
      deck.map((movie, index) => ({
        movieId: movie.movie.id,
        rank: firstRank + index,
        score: movie.score,
      })),
    );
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

    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  private normalizeTmdbMovie(
    movie: TmdbMovie,
    genreNameById: Map<number, string>,
  ): {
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
  } | null {
    const title = movie.title?.trim();
    if (!movie.id || !title || !hasRussianTitle(title)) {
      return null;
    }

    return {
      poiskinoId: String(movie.id),
      title,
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

  private getAllowedPosterUrl(posterUrl: string | null | undefined): URL | null {
    if (!posterUrl) {
      return null;
    }

    try {
      const url = new URL(posterUrl);
      const isAllowed =
        url.origin === 'https://image.tmdb.org' &&
        url.pathname.startsWith('/t/p/w500/') &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash;

      return isAllowed ? url : null;
    } catch {
      return null;
    }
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

  private async prefillMoviePool(
    sessionId: string,
    preferences: SessionPreference[],
  ): Promise<Movie[]> {
    const feedState = await this.moviesRepository.findMovieFeedState(sessionId);
    if (!feedState || feedState.tmdbExhausted) {
      return [];
    }

    const genreIds = this.uniqueSorted(
      preferences.flatMap((preference) => preference.genreIds),
    );
    const releaseYearFrom = this.minDefined(
      preferences.map((preference) => preference.releaseYearFrom),
    );
    const criteria =
      releaseYearFrom === undefined
        ? { genreIds }
        : {
            genreIds,
            releaseYearFrom,
            releaseYearTo: this.getCurrentYear(),
          };
    const genreNameById = await this.getGenreNameById();
    const movies: Movie[] = [];

    for (
      let page = feedState.nextTmdbPage;
      page < feedState.nextTmdbPage + MAX_TMDB_DECK_PREFILL_PAGES &&
      page <= MAX_TMDB_DISCOVER_PAGE;
      page += 1
    ) {
      const response = await this.tmdbClient.discoverMovies(criteria, page);
      if (response.totalPages === 0) {
        return movies;
      }

      for (const movie of response.movies) {
        const normalized = this.normalizeTmdbMovie(movie, genreNameById);
        if (normalized) {
          movies.push(await this.moviesRepository.upsertFromExternal(normalized));
        }
      }

      const totalPages = Math.min(response.totalPages, MAX_TMDB_DISCOVER_PAGE);
      const exhausted = page >= totalPages;
      await this.moviesRepository.updateMovieFeedState(sessionId, {
        nextTmdbPage: Math.min(page + 1, MAX_TMDB_DISCOVER_PAGE + 1),
        tmdbExhausted: exhausted,
      });
      if (exhausted) {
        return movies;
      }
    }

    if (
      feedState.nextTmdbPage + MAX_TMDB_DECK_PREFILL_PAGES >
      MAX_TMDB_DISCOVER_PAGE
    ) {
      await this.moviesRepository.updateMovieFeedState(sessionId, {
        nextTmdbPage: MAX_TMDB_DISCOVER_PAGE + 1,
        tmdbExhausted: true,
      });
    }

    return movies;
  }

  private mergeCandidateMovies(
    cachedMovies: Movie[],
    fetchedMovies: Movie[],
    existingMovieIds: Set<string>,
  ): Movie[] {
    const candidates = new Map<string, Movie>();

    for (const movie of [...cachedMovies, ...fetchedMovies]) {
      if (!existingMovieIds.has(movie.id)) {
        candidates.set(movie.id, movie);
      }
    }

    return [...candidates.values()];
  }

  private buildRankedDeck(
    movies: Movie[],
    preferences: SessionPreference[],
  ): Array<{ movie: Movie; score: number }> {
    const excludedGenreIds = new Set(
      preferences.flatMap((preference) => preference.excludedGenreIds),
    );
    const currentYear = this.getCurrentYear();

    return movies
      .filter((movie) => {
        return (
          hasRussianTitle(movie.title) &&
          !this.hasOnlyExcludedGenres(movie.genreIds, excludedGenreIds) &&
          this.isAllowedByYear(movie.releaseYear, preferences, currentYear)
        );
      })
      .map((movie) => ({
        movie,
        score: this.scoreMovie(
          movie,
          preferences,
          excludedGenreIds,
          currentYear,
        ),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }

        return (b.movie.rating ?? 0) - (a.movie.rating ?? 0);
      });
  }

  private scoreMovie(
    movie: Movie,
    preferences: SessionPreference[],
    excludedGenreIds: Set<number>,
    currentYear: number,
  ): number {
    let score = Math.floor(Math.random() * 10);

    for (const preference of preferences) {
      if (this.hasGenreOverlap(movie.genreIds, preference.genreIds)) {
        score += 30;
      }

      if (
        preference.minRating !== null &&
        movie.rating !== null &&
        movie.rating >= preference.minRating
      ) {
        score += 15;
      }

      if (
        movie.releaseYear !== null &&
        this.isInsideCurrentYearRange(
          movie.releaseYear,
          preference.releaseYearFrom,
          currentYear,
        )
      ) {
        score += 10;
      }
    }

    if (movie.genreIds.some((genreId) => excludedGenreIds.has(genreId))) {
      score -= 20;
    }

    return score;
  }

  private hasOnlyExcludedGenres(
    movieGenreIds: number[],
    excludedGenreIds: Set<number>,
  ): boolean {
    return (
      movieGenreIds.length > 0 &&
      movieGenreIds.every((genreId) => excludedGenreIds.has(genreId))
    );
  }

  private hasGenreOverlap(
    movieGenreIds: number[],
    preferredGenreIds: number[],
  ) {
    const movieGenres = new Set(movieGenreIds);
    return preferredGenreIds.some((genreId) => movieGenres.has(genreId));
  }

  private isAllowedByYear(
    releaseYear: number | null,
    preferences: SessionPreference[],
    currentYear: number,
  ): boolean {
    const releaseYearFromValues = preferences
      .map((preference) => preference.releaseYearFrom)
      .filter((value): value is number => value !== null);

    if (releaseYearFromValues.length === 0) {
      return true;
    }

    if (releaseYear === null || releaseYear > currentYear) {
      return false;
    }

    return releaseYearFromValues.some((from) => releaseYear >= from);
  }

  private isInsideCurrentYearRange(
    releaseYear: number,
    from: number | null,
    currentYear: number,
  ): boolean {
    if (from === null) {
      return false;
    }

    return releaseYear >= from && releaseYear <= currentYear;
  }

  private minDefined(
    values: Array<number | null | undefined>,
  ): number | undefined {
    const definedValues = values.filter((value): value is number => {
      return value !== null && value !== undefined;
    });

    return definedValues.length > 0 ? Math.min(...definedValues) : undefined;
  }

  private getCurrentYear(): number {
    return new Date().getFullYear();
  }

  private uniqueSorted(values: number[]): number[] {
    return [...new Set(values)].sort((a, b) => a - b);
  }
}
