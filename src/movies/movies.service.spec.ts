import { MoviesRepository } from './movies.repository';
import { MoviesService } from './movies.service';
import { PoiskinoClient } from './poiskino.client';
import { PreferencesRepository } from '../preferences/preferences.repository';
import { SessionsService } from '../sessions/sessions.service';

describe('MoviesService', () => {
  it('returns next cached movie for participant', async () => {
    const movie = {
      id: 'movie-1',
      poiskinoId: 'pk-1',
      title: 'Arrival',
      originalTitle: 'Arrival',
      description: null,
      posterUrl: null,
      rating: 7.9,
      releaseYear: 2016,
      durationMinutes: 116,
      genres: ['sci-fi'],
      payload: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const moviesRepository = {
      findNextForParticipant: jest.fn().mockResolvedValue(movie),
    } as unknown as jest.Mocked<MoviesRepository>;
    const preferencesRepository = {
      findBySession: jest.fn().mockResolvedValue([
        {
          genres: ['sci-fi'],
          minRating: 7,
          releaseYearFrom: 2000,
          releaseYearTo: null,
        },
      ]),
    } as unknown as jest.Mocked<PreferencesRepository>;
    const poiskinoClient = {
      searchMovies: jest.fn(),
      getGenres: jest.fn(),
    } as unknown as jest.Mocked<PoiskinoClient>;
    const sessionsService = {
      ensureSelectionReady: jest.fn(),
    } as unknown as jest.Mocked<SessionsService>;
    const service = new MoviesService(
      moviesRepository,
      preferencesRepository,
      poiskinoClient,
      sessionsService,
    );

    const result = await service.getNextMovie('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      nickname: null,
      isCreator: false,
      leftAt: null,
    });

    expect(result?.title).toBe('Arrival');
    expect(sessionsService.ensureSelectionReady.mock.calls[0]).toEqual([
      'session-1',
      {
        id: 'participant-1',
        sessionId: 'session-1',
        nickname: null,
        isCreator: false,
        leftAt: null,
      },
    ]);
    expect(poiskinoClient.searchMovies.mock.calls).toHaveLength(0);
  });

  it('does not fetch a movie until selection is ready', async () => {
    const moviesRepository = {
      findNextForParticipant: jest.fn(),
    } as unknown as jest.Mocked<MoviesRepository>;
    const preferencesRepository = {
      findBySession: jest.fn(),
    } as unknown as jest.Mocked<PreferencesRepository>;
    const poiskinoClient = {
      searchMovies: jest.fn(),
      getGenres: jest.fn(),
    } as unknown as jest.Mocked<PoiskinoClient>;
    const sessionsService = {
      ensureSelectionReady: jest
        .fn()
        .mockRejectedValue(
          new Error('Waiting for both participants to set preferences'),
        ),
    } as unknown as jest.Mocked<SessionsService>;
    const service = new MoviesService(
      moviesRepository,
      preferencesRepository,
      poiskinoClient,
      sessionsService,
    );

    await expect(
      service.getNextMovie('session-1', {
        id: 'participant-1',
        sessionId: 'session-1',
        nickname: null,
        isCreator: false,
        leftAt: null,
      }),
    ).rejects.toThrow('Waiting for both participants to set preferences');

    expect(preferencesRepository.findBySession.mock.calls).toHaveLength(0);
    expect(moviesRepository.findNextForParticipant.mock.calls).toHaveLength(0);
    expect(poiskinoClient.searchMovies.mock.calls).toHaveLength(0);
  });

  it('returns normalized movie genres', async () => {
    const moviesRepository = {} as unknown as jest.Mocked<MoviesRepository>;
    const preferencesRepository =
      {} as unknown as jest.Mocked<PreferencesRepository>;
    const poiskinoClient = {
      getGenres: jest.fn().mockResolvedValue([
        { name: 'комедия', slug: 'comedy' },
        { name: ' драма ', slug: ' drama ' },
        { name: 'комедия', slug: 'duplicate' },
        { name: '' },
        { slug: 'empty-name' },
      ]),
    } as unknown as jest.Mocked<PoiskinoClient>;
    const sessionsService = {} as unknown as jest.Mocked<SessionsService>;
    const service = new MoviesService(
      moviesRepository,
      preferencesRepository,
      poiskinoClient,
      sessionsService,
    );

    await expect(service.getGenres()).resolves.toEqual({
      genres: [
        { name: 'драма', slug: 'drama' },
        { name: 'комедия', slug: 'comedy' },
      ],
    });
  });
});
