import { Movie } from '@prisma/client';
import { ParticipantContext } from '../common/types/participant-context.type';
import { PreferencesRepository } from '../preferences/preferences.repository';
import { SessionsService } from '../sessions/sessions.service';
import { MoviesRepository } from './movies.repository';
import { MoviesService } from './movies.service';
import { TmdbClient } from './tmdb.client';

describe('MoviesService', () => {
  const participant: ParticipantContext = {
    id: 'participant-1',
    sessionId: 'session-1',
    nickname: null,
    isCreator: false,
    leftAt: null,
  };

  const movie = createMovie({
    id: 'movie-1',
    poiskinoId: '550',
    title: 'Fight Club',
    rating: 8.4,
    releaseYear: 1999,
    genreIds: [18],
    genres: ['драма'],
  });

  it('returns the assigned current movie after reload', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findCurrentCursor.mockResolvedValue({
      id: 'cursor-1',
      sessionId: 'session-1',
      participantId: 'participant-1',
      currentMovieId: 'movie-1',
      tmdbPage: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
      currentMovie: movie,
    });
    moviesRepository.hasParticipantSwipedMovie.mockResolvedValue(false);

    await expect(service.getNextMovie('session-1', participant)).resolves.toEqual(
      {
        id: 'movie-1',
        poiskinoId: '550',
        title: 'Fight Club',
        originalTitle: null,
        description: null,
        posterUrl: null,
        rating: 8.4,
        releaseYear: 1999,
        durationMinutes: null,
        genres: ['драма'],
      },
    );

    expect(tmdbClient.discoverMovies.mock.calls).toHaveLength(0);
  });

  it('does not fetch a movie until selection is ready', async () => {
    const { service } = createService({
      ensureSelectionReady: jest
        .fn()
        .mockRejectedValue(
          new Error('Waiting for both participants to set preferences'),
        ),
    });

    await expect(service.getNextMovie('session-1', participant)).rejects.toThrow(
      'Waiting for both participants to set preferences',
    );
  });

  it('builds shared filters and assigns a movie from TMDB discover', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findNextForParticipant
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(movie);
    tmdbClient.discoverMovies.mockResolvedValue({
      page: 1,
      totalPages: 1,
      movies: [
        {
          id: 550,
          title: ' Fight Club ',
          original_title: 'Fight Club',
          overview: 'Underground club.',
          poster_path: '/poster.jpg',
          vote_average: 8.4,
          release_date: '1999-10-15',
          genre_ids: [18],
        },
      ],
    });

    await expect(service.getNextMovie('session-1', participant)).resolves.toEqual(
      expect.objectContaining({
        id: 'movie-1',
        title: 'Fight Club',
      }),
    );

    expect(tmdbClient.discoverMovies.mock.calls[0]).toEqual([
      {
        genreIds: [18, 35],
        minRating: 7,
        releaseYearFrom: 2000,
        releaseYearTo: 2020,
      },
      1,
    ]);
    expect(moviesRepository.upsertFromExternal.mock.calls[0]?.[0]).toEqual({
      poiskinoId: '550',
      title: 'Fight Club',
      originalTitle: 'Fight Club',
      description: 'Underground club.',
      posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
      rating: 8.4,
      releaseYear: 1999,
      durationMinutes: null,
      genreIds: [18],
      genres: ['драма'],
      payload: expect.objectContaining({ id: 550 }),
    });
    expect(moviesRepository.assignCurrentMovie.mock.calls[0]?.[0]).toEqual({
      sessionId: 'session-1',
      participantId: 'participant-1',
      movieId: 'movie-1',
      tmdbPage: 1,
    });
  });

  it('loads the next TMDB page when the current page is exhausted', async () => {
    const { service, moviesRepository, tmdbClient } = createService({
      cursor: {
        id: 'cursor-1',
        sessionId: 'session-1',
        participantId: 'participant-1',
        currentMovieId: null,
        tmdbPage: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        currentMovie: null,
      },
    });
    moviesRepository.findNextForParticipant
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(movie);
    tmdbClient.discoverMovies
      .mockResolvedValueOnce({
        page: 1,
        totalPages: 2,
        movies: [],
      })
      .mockResolvedValueOnce({
        page: 2,
        totalPages: 2,
        movies: [{ id: 550, title: 'Fight Club', genre_ids: [18] }],
      });

    await expect(service.getNextMovie('session-1', participant)).resolves.toEqual(
      expect.objectContaining({ id: 'movie-1' }),
    );

    expect(tmdbClient.discoverMovies.mock.calls[0]).toEqual([
      expect.any(Object),
      1,
    ]);
    expect(tmdbClient.discoverMovies.mock.calls[1]).toEqual([
      expect.any(Object),
      2,
    ]);
    expect(moviesRepository.advanceCursor.mock.calls[0]?.[0]).toEqual({
      sessionId: 'session-1',
      participantId: 'participant-1',
      tmdbPage: 2,
    });
    expect(moviesRepository.assignCurrentMovie.mock.calls[0]?.[0]).toEqual({
      sessionId: 'session-1',
      participantId: 'participant-1',
      movieId: 'movie-1',
      tmdbPage: 2,
    });
  });

  it('returns null for incompatible shared release years', async () => {
    const { service, moviesRepository, tmdbClient, preferencesRepository } =
      createService();
    preferencesRepository.findActiveBySession.mockResolvedValue([
      createPreference({ releaseYearFrom: 2025, releaseYearTo: 2030 }),
      createPreference({ releaseYearFrom: 2000, releaseYearTo: 2020 }),
    ]);

    await expect(service.getNextMovie('session-1', participant)).resolves.toBeNull();

    expect(moviesRepository.findNextForParticipant.mock.calls).toHaveLength(0);
    expect(tmdbClient.discoverMovies.mock.calls).toHaveLength(0);
  });

  it('clears the assigned movie', async () => {
    const { service, moviesRepository } = createService();

    await service.clearCurrentMovie('session-1', 'participant-1');

    expect(moviesRepository.clearCurrentMovie.mock.calls[0]).toEqual([
      'session-1',
      'participant-1',
    ]);
  });

  it('returns normalized movie genres', async () => {
    const { service, tmdbClient } = createService();
    tmdbClient.getGenres.mockResolvedValue([
      { id: 35, name: 'комедия' },
      { id: 18, name: ' драма ' },
      { id: 35, name: 'duplicate' },
      { id: 1, name: '' },
      { name: 'empty-id' },
    ]);

    await expect(service.getGenres()).resolves.toEqual({
      genres: [
        { id: 18, name: 'драма' },
        { id: 35, name: 'комедия' },
      ],
    });
  });

  it('caches movie genres between requests', async () => {
    const { service, tmdbClient } = createService();
    tmdbClient.getGenres.mockResolvedValue([{ id: 18, name: 'драма' }]);

    await expect(service.getGenres()).resolves.toEqual({
      genres: [{ id: 18, name: 'драма' }],
    });
    await expect(service.getGenres()).resolves.toEqual({
      genres: [{ id: 18, name: 'драма' }],
    });

    expect(tmdbClient.getGenres.mock.calls).toHaveLength(1);
  });
});

function createService(options: {
  ensureSelectionReady?: jest.Mock;
  cursor?: Awaited<ReturnType<MoviesRepository['findCurrentCursor']>>;
} = {}) {
  const moviesRepository = {
    findCurrentCursor: jest.fn().mockResolvedValue(options.cursor ?? null),
    hasParticipantSwipedMovie: jest.fn(),
    findNextForParticipant: jest.fn(),
    upsertFromExternal: jest.fn(),
    assignCurrentMovie: jest.fn(),
    advanceCursor: jest.fn(),
    clearCurrentMovie: jest.fn(),
  } as unknown as jest.Mocked<MoviesRepository>;
  const tmdbClient = {
    getGenres: jest.fn().mockResolvedValue([{ id: 18, name: 'драма' }]),
    discoverMovies: jest.fn(),
  } as unknown as jest.Mocked<TmdbClient>;
  const sessionsService = {
    ensureSelectionReady: options.ensureSelectionReady ?? jest.fn(),
  } as unknown as jest.Mocked<SessionsService>;
  const preferencesRepository = {
    findActiveBySession: jest.fn().mockResolvedValue([
      createPreference({
        genreIds: [18],
        minRating: 6,
        releaseYearFrom: 1990,
        releaseYearTo: 2020,
      }),
      createPreference({
        genreIds: [35],
        minRating: 7,
        releaseYearFrom: 2000,
        releaseYearTo: 2026,
      }),
    ]),
  } as unknown as jest.Mocked<PreferencesRepository>;
  const service = new MoviesService(
    moviesRepository,
    tmdbClient,
    sessionsService,
    preferencesRepository,
  );

  return {
    service,
    moviesRepository,
    tmdbClient,
    sessionsService,
    preferencesRepository,
  };
}

function createMovie(overrides: Partial<Movie> = {}): Movie {
  return {
    id: 'movie-id',
    poiskinoId: 'poiskino-id',
    title: 'Movie',
    originalTitle: null,
    description: null,
    posterUrl: null,
    rating: null,
    releaseYear: null,
    durationMinutes: null,
    genreIds: [],
    genres: [],
    payload: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function createPreference(overrides: {
  genreIds?: number[];
  minRating?: number | null;
  releaseYearFrom?: number | null;
  releaseYearTo?: number | null;
} = {}) {
  return {
    id: 'preferences-id',
    sessionId: 'session-1',
    participantId: 'participant-id',
    genreIds: overrides.genreIds ?? [18],
    minRating: overrides.minRating ?? null,
    releaseYearFrom: overrides.releaseYearFrom ?? null,
    releaseYearTo: overrides.releaseYearTo ?? null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}
