import { Movie, SessionPreference } from '@prisma/client';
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
    isCreator: false,
    leftAt: null,
  };

  const movie = createMovie({
    id: 'movie-1',
    poiskinoId: '550',
    title: 'Бойцовский клуб',
    rating: 8.4,
    releaseYear: 1999,
    genreIds: [18],
    genres: ['драма'],
  });

  afterEach(() => {
    jest.restoreAllMocks();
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

    await expect(
      service.getNextMovie('session-1', participant),
    ).resolves.toEqual({
      movie: {
        id: 'movie-1',
        poiskinoId: '550',
        title: 'Бойцовский клуб',
        originalTitle: null,
        description: null,
        posterUrl: null,
        rating: 8.4,
        releaseYear: 1999,
        durationMinutes: null,
        genres: ['драма'],
      },
    });

    expect(
      moviesRepository.findNextDeckMovieForParticipant.mock.calls,
    ).toHaveLength(0);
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

    await expect(
      service.getNextMovie('session-1', participant),
    ).rejects.toThrow('Waiting for both participants to set preferences');
  });

  it('returns the next movie from an existing room deck without TMDB calls', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.countDeckMovies.mockResolvedValue(1);
    moviesRepository.findNextDeckMovieForParticipant.mockResolvedValue(movie);

    await expect(
      service.getNextMovie('session-1', participant),
    ).resolves.toEqual(
      expect.objectContaining({
        movie: expect.objectContaining({
          id: 'movie-1',
          title: 'Бойцовский клуб',
        }),
      }),
    );

    expect(
      moviesRepository.findNextDeckMovieForParticipant.mock.calls[0],
    ).toEqual(['session-1', 'participant-1']);
    expect(moviesRepository.assignCurrentMovie.mock.calls[0]?.[0]).toEqual({
      sessionId: 'session-1',
      participantId: 'participant-1',
      movieId: 'movie-1',
      tmdbPage: 1,
    });
    expect(tmdbClient.discoverMovies.mock.calls).toHaveLength(0);
  });

  it('returns null when the current participant has no next movie', async () => {
    const { service, moviesRepository } = createService();
    moviesRepository.findNextDeckMovieForParticipant.mockResolvedValue(null);

    await expect(service.getNextMovie('session-1', participant)).resolves.toEqual({
      movie: null,
    });

    expect(
      moviesRepository.findNextDeckMovieForParticipant.mock.calls[1],
    ).toEqual(['session-1', 'participant-1']);
  });

  it('creates a scored room deck and soft-excludes movies with only rejected genres', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const { service, moviesRepository, tmdbClient } = createService();
    const strongDrama = createMovie({
      id: 'movie-drama',
      rating: 8,
      releaseYear: 2000,
      genreIds: [18],
    });
    const strongComedy = createMovie({
      id: 'movie-comedy',
      rating: 7,
      releaseYear: 2010,
      genreIds: [35],
    });
    const mixedRejectedComedy = createMovie({
      id: 'movie-mixed-rejected-comedy',
      rating: 9,
      releaseYear: 2015,
      genreIds: [35, 27],
    });
    const excludedHorror = createMovie({
      id: 'movie-horror',
      rating: 10,
      releaseYear: 2020,
      genreIds: [27],
    });
    const fillerMovies = Array.from({ length: 297 }, (_, index) =>
      createMovie({
        id: `movie-filler-${index}`,
        rating: 5,
        releaseYear: 2005,
        genreIds: [12],
      }),
    );
    moviesRepository.findCandidatePool.mockResolvedValue([
      excludedHorror,
      mixedRejectedComedy,
      strongComedy,
      strongDrama,
      ...fillerMovies,
    ]);

    await service.ensureDeckForSession('session-1');

    const createdDeck = moviesRepository.createDeckMovies.mock.calls[0]?.[1];
    expect(createdDeck).toBeDefined();
    expect(createdDeck).toHaveLength(300);
    expect(createdDeck?.some((entry) => entry.movieId === 'movie-horror')).toBe(
      false,
    );
    expect(
      createdDeck?.some((entry) => {
        return entry.movieId === 'movie-mixed-rejected-comedy';
      }),
    ).toBe(true);
    expect(createdDeck?.[0]).toEqual({
      movieId: 'movie-drama',
      rank: 1,
      score: 80,
    });
    expect(createdDeck?.[1]).toEqual({
      movieId: 'movie-comedy',
      rank: 2,
      score: 80,
    });
    expect(createdDeck?.[2]).toEqual({
      movieId: 'movie-mixed-rejected-comedy',
      rank: 3,
      score: 60,
    });
    expect(tmdbClient.discoverMovies.mock.calls).toHaveLength(0);
  });

  it('keeps movies that combine rejected genres with a participant preferred genre', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const { service, moviesRepository, preferencesRepository } =
      createService();
    const mixedCurrentSessionMovie = createMovie({
      id: 'movie-current-session-mixed',
      rating: 10,
      releaseYear: 2025,
      genreIds: [16, 12, 35, 27],
    });
    const onlyRejectedMovie = createMovie({
      id: 'movie-only-rejected',
      rating: 10,
      releaseYear: 2025,
      genreIds: [16, 27],
    });
    preferencesRepository.findActiveBySession.mockResolvedValue([
      createPreference({
        participantId: 'participant-1',
        genreIds: [35, 16, 12],
        excludedGenreIds: [28, 27, 10402],
        minRating: 7,
        releaseYearFrom: 2010,
      }),
      createPreference({
        participantId: 'participant-2',
        genreIds: [27],
        excludedGenreIds: [16, 10402, 10751],
        minRating: 6,
        releaseYearFrom: 2020,
      }),
    ]);
    moviesRepository.findCandidatePool.mockResolvedValue([
      onlyRejectedMovie,
      mixedCurrentSessionMovie,
    ]);

    await service.ensureDeckForSession('session-1');

    expect(moviesRepository.createDeckMovies.mock.calls[0]?.[1]).toEqual([
      {
        movieId: 'movie-current-session-mixed',
        rank: 1,
        score: 90,
      },
    ]);
  });

  it('hard-filters movies outside selected years up to the current year', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const currentYear = new Date().getFullYear();
    const { service, moviesRepository, preferencesRepository } =
      createService();
    preferencesRepository.findActiveBySession.mockResolvedValue([
      createPreference({
        participantId: 'participant-1',
        genreIds: [18],
        releaseYearFrom: currentYear - 10,
      }),
      createPreference({
        participantId: 'participant-2',
        genreIds: [35],
        releaseYearFrom: currentYear - 5,
      }),
    ]);
    moviesRepository.findCandidatePool.mockResolvedValue([
      createMovie({
        id: 'movie-too-old',
        releaseYear: currentYear - 11,
        genreIds: [18],
      }),
      createMovie({
        id: 'movie-current',
        releaseYear: currentYear,
        genreIds: [35],
      }),
      createMovie({
        id: 'movie-future',
        releaseYear: currentYear + 1,
        genreIds: [18],
      }),
      createMovie({
        id: 'movie-unknown-year',
        releaseYear: null,
        genreIds: [18],
      }),
    ]);

    await service.ensureDeckForSession('session-1');

    expect(moviesRepository.createDeckMovies.mock.calls[0]?.[1]).toEqual([
      {
        movieId: 'movie-current',
        rank: 1,
        score: 50,
      },
    ]);
  });

  it('prefills the local movie pool before creating a small deck', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findCandidatePool.mockResolvedValue([]);
    moviesRepository.upsertFromExternal.mockResolvedValue(movie);
    tmdbClient.discoverMovies.mockResolvedValue({
      page: 1,
      totalPages: 1,
      movies: [
        {
          id: 550,
          title: ' Бойцовский клуб ',
          original_title: 'Fight Club',
          overview: 'Underground club.',
          poster_path: '/poster.jpg',
          vote_average: 8.4,
          release_date: '1999-10-15',
          genre_ids: [18],
        },
      ],
    });

    await service.ensureDeckForSession('session-1');

    expect(tmdbClient.discoverMovies.mock.calls[0]).toEqual([
      {
        genreIds: [18, 35],
        releaseYearFrom: 1990,
        releaseYearTo: new Date().getFullYear(),
      },
      1,
    ]);
    expect(moviesRepository.upsertFromExternal.mock.calls[0]?.[0]).toEqual({
      poiskinoId: '550',
      title: 'Бойцовский клуб',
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
    expect(moviesRepository.createDeckMovies.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({
        movieId: 'movie-1',
        rank: 1,
      }),
    ]);
    expect(moviesRepository.updateMovieFeedState.mock.calls[0]?.[1]).toEqual({
      nextTmdbPage: 2,
      tmdbExhausted: true,
    });
  });

  it('fetches from TMDB when a full local candidate pool is rejected by hard filters', async () => {
    const currentYear = new Date().getFullYear();
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findCandidatePool.mockResolvedValue(
      Array.from({ length: 300 }, (_, index) =>
        createMovie({
          id: `movie-too-old-${index}`,
          releaseYear: currentYear - 40,
        }),
      ),
    );
    const fetched = createMovie({
      id: 'movie-fetched',
      releaseYear: currentYear,
      genreIds: [18],
    });
    moviesRepository.upsertFromExternal.mockResolvedValue(fetched);
    tmdbClient.discoverMovies.mockResolvedValue({
      page: 1,
      totalPages: 1,
      movies: [
        {
          id: 501,
          title: 'Новый фильм',
          release_date: `${currentYear}-01-01`,
          genre_ids: [18],
        },
      ],
    });

    await service.ensureDeckForSession('session-1');

    expect(tmdbClient.discoverMovies.mock.calls).toHaveLength(1);
    expect(moviesRepository.createDeckMovies.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({ movieId: 'movie-fetched', rank: 1 }),
    ]);
  });

  it('replenishes an exhausted participant deck and returns a fetched movie', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findNextDeckMovieForParticipant
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(movie);
    moviesRepository.findCandidatePool.mockResolvedValue([]);
    moviesRepository.upsertFromExternal.mockResolvedValue(movie);
    tmdbClient.discoverMovies.mockResolvedValue({
      page: 1,
      totalPages: 1,
      movies: [{ id: 550, title: 'Бойцовский клуб', genre_ids: [18] }],
    });

    await expect(
      service.getNextMovie('session-1', participant),
    ).resolves.toEqual({
      movie: expect.objectContaining({ id: 'movie-1' }),
    });

    expect(moviesRepository.createDeckMovies.mock.calls).toHaveLength(1);
    expect(moviesRepository.assignCurrentMovie.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ movieId: 'movie-1' }),
    );
  });

  it('continues TMDB replenishment from the session feed page', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findCandidatePool.mockResolvedValue([]);
    moviesRepository.findMovieFeedState.mockResolvedValue({
      nextTmdbPage: 16,
      tmdbExhausted: false,
    });
    tmdbClient.discoverMovies.mockResolvedValue({
      page: 16,
      totalPages: 16,
      movies: [],
    });

    await service.ensureDeckForSession('session-1');

    expect(tmdbClient.discoverMovies.mock.calls[0]?.[1]).toBe(16);
    expect(moviesRepository.updateMovieFeedState.mock.calls[0]).toEqual([
      'session-1',
      { nextTmdbPage: 17, tmdbExhausted: true },
    ]);
  });

  it('skips TMDB movies without Russian titles', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findCandidatePool.mockResolvedValue([]);
    tmdbClient.discoverMovies.mockResolvedValue({
      page: 1,
      totalPages: 1,
      movies: [
        {
          id: 550,
          title: 'Fight Club',
          original_title: 'Fight Club',
          overview: 'Underground club.',
          poster_path: '/poster.jpg',
          vote_average: 8.4,
          release_date: '1999-10-15',
          genre_ids: [18],
        },
      ],
    });

    await service.ensureDeckForSession('session-1');

    expect(moviesRepository.upsertFromExternal.mock.calls).toHaveLength(0);
    expect(moviesRepository.createDeckMovies.mock.calls).toHaveLength(0);
  });

  it('does not use original title as a fallback for missing Russian title', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findCandidatePool.mockResolvedValue([]);
    tmdbClient.discoverMovies.mockResolvedValue({
      page: 1,
      totalPages: 1,
      movies: [
        {
          id: 550,
          title: '',
          original_title: 'Бойцовский клуб',
          genre_ids: [18],
        },
      ],
    });

    await service.ensureDeckForSession('session-1');

    expect(moviesRepository.upsertFromExternal.mock.calls).toHaveLength(0);
  });

  it('does not add cached movies without Russian titles to a deck', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findCandidatePool.mockResolvedValue([
      createMovie({
        id: 'movie-english',
        title: 'Fight Club',
        rating: 9,
        releaseYear: 1999,
        genreIds: [18],
      }),
      createMovie({
        id: 'movie-russian',
        title: 'Бойцовский клуб',
        rating: 8,
        releaseYear: 1999,
        genreIds: [18],
      }),
    ]);

    await service.ensureDeckForSession('session-1');

    expect(moviesRepository.createDeckMovies.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({
        movieId: 'movie-russian',
      }),
    ]);
    expect(tmdbClient.discoverMovies.mock.calls).toHaveLength(1);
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

  it('proxies an allowed TMDB poster stored for a movie', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findById.mockResolvedValue(
      createMovie({
        posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
      }),
    );
    tmdbClient.getPoster.mockResolvedValue({
      bytes: new Uint8Array([1, 2, 3]),
      contentType: 'image/jpeg',
    });

    await expect(service.getPoster('movie-1')).resolves.toEqual({
      bytes: new Uint8Array([1, 2, 3]),
      contentType: 'image/jpeg',
    });
    expect(tmdbClient.getPoster.mock.calls[0]).toEqual([
      new URL('https://image.tmdb.org/t/p/w500/poster.jpg'),
    ]);
  });

  it('rejects poster URLs outside the expected TMDB image path', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findById.mockResolvedValue(
      createMovie({ posterUrl: 'https://example.com/poster.jpg' }),
    );

    await expect(service.getPoster('movie-1')).rejects.toThrow(
      'Movie poster not found',
    );
    expect(tmdbClient.getPoster.mock.calls).toHaveLength(0);
  });

  it('returns not found when TMDB cannot provide the poster image', async () => {
    const { service, moviesRepository, tmdbClient } = createService();
    moviesRepository.findById.mockResolvedValue(
      createMovie({
        posterUrl: 'https://image.tmdb.org/t/p/w500/missing.jpg',
      }),
    );
    tmdbClient.getPoster.mockResolvedValue(null);

    await expect(service.getPoster('movie-1')).rejects.toThrow(
      'Movie poster not found',
    );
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

  it('retries genre loading after an empty upstream response', async () => {
    const { service, tmdbClient } = createService();
    tmdbClient.getGenres
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 18, name: 'драма' }]);

    await expect(service.getGenres()).resolves.toEqual({ genres: [] });
    await expect(service.getGenres()).resolves.toEqual({
      genres: [{ id: 18, name: 'драма' }],
    });

    expect(tmdbClient.getGenres.mock.calls).toHaveLength(2);
  });

  it('serves stale genres when a refresh returns no genres', async () => {
    jest.useFakeTimers();

    try {
      const { service, tmdbClient } = createService();
      tmdbClient.getGenres
        .mockResolvedValueOnce([{ id: 18, name: 'драма' }])
        .mockResolvedValueOnce([]);

      await expect(service.getGenres()).resolves.toEqual({
        genres: [{ id: 18, name: 'драма' }],
      });

      jest.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);

      await expect(service.getGenres()).resolves.toEqual({
        genres: [{ id: 18, name: 'драма' }],
      });

      expect(tmdbClient.getGenres.mock.calls).toHaveLength(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('shares an in-flight genre load between concurrent requests', async () => {
    const { service, tmdbClient } = createService();
    let resolveGenres!: (genres: Array<{ id: number; name: string }>) => void;
    tmdbClient.getGenres.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveGenres = resolve;
      }),
    );

    const first = service.getGenres();
    const second = service.getGenres();
    resolveGenres([{ id: 18, name: 'драма' }]);

    await expect(Promise.all([first, second])).resolves.toEqual([
      { genres: [{ id: 18, name: 'драма' }] },
      { genres: [{ id: 18, name: 'драма' }] },
    ]);
    expect(tmdbClient.getGenres.mock.calls).toHaveLength(1);
  });
});

function createService(
  options: {
    ensureSelectionReady?: jest.Mock;
    cursor?: Awaited<ReturnType<MoviesRepository['findCurrentCursor']>>;
  } = {},
) {
  const moviesRepository = {
    countDeckMovies: jest.fn().mockResolvedValue(0),
    findNextDeckRank: jest.fn().mockResolvedValue(1),
    findDeckMovieIds: jest.fn().mockResolvedValue([]),
    createDeckMovies: jest.fn(),
    findCandidatePool: jest.fn().mockResolvedValue([]),
    findNextDeckMovieForParticipant: jest.fn(),
    findCurrentCursor: jest.fn().mockResolvedValue(options.cursor ?? null),
    hasParticipantSwipedMovie: jest.fn(),
    upsertFromExternal: jest.fn(),
    findById: jest.fn(),
    findMovieFeedState: jest.fn().mockResolvedValue({
      nextTmdbPage: 1,
      tmdbExhausted: false,
    }),
    updateMovieFeedState: jest.fn(),
    assignCurrentMovie: jest.fn(),
    advanceCursor: jest.fn(),
    clearCurrentMovie: jest.fn(),
  } as unknown as jest.Mocked<MoviesRepository>;
  const tmdbClient = {
    getGenres: jest.fn().mockResolvedValue([{ id: 18, name: 'драма' }]),
    discoverMovies: jest.fn().mockResolvedValue({
      page: 1,
      totalPages: 0,
      movies: [],
    }),
    getPoster: jest.fn(),
  } as unknown as jest.Mocked<TmdbClient>;
  const sessionsService = {
    ensureSelectionReady: options.ensureSelectionReady ?? jest.fn(),
  } as unknown as jest.Mocked<SessionsService>;
  const preferencesRepository = {
    findActiveBySession: jest.fn().mockResolvedValue([
      createPreference({
        participantId: 'participant-1',
        genreIds: [18],
        excludedGenreIds: [27],
        minRating: 6,
        releaseYearFrom: 1990,
      }),
      createPreference({
        participantId: 'participant-2',
        genreIds: [35],
        minRating: 7,
        releaseYearFrom: 2000,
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
    title: 'Фильм',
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

function createPreference(
  overrides: {
    participantId?: string;
    genreIds?: number[];
    excludedGenreIds?: number[];
    minRating?: number | null;
    releaseYearFrom?: number | null;
  } = {},
): SessionPreference {
  return {
    id: `preferences-${overrides.participantId ?? 'participant-id'}`,
    sessionId: 'session-1',
    participantId: overrides.participantId ?? 'participant-id',
    genreIds: overrides.genreIds ?? [18],
    excludedGenreIds: overrides.excludedGenreIds ?? [],
    minRating: overrides.minRating ?? null,
    releaseYearFrom: overrides.releaseYearFrom ?? null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}
