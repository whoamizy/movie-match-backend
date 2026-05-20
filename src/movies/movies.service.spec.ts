import { MoviesRepository } from './movies.repository';
import { MoviesService } from './movies.service';
import { TmdbClient } from './tmdb.client';
import { SessionsService } from '../sessions/sessions.service';

describe('MoviesService', () => {
  it('returns not implemented for next movie after selection is ready', async () => {
    const moviesRepository = {} as unknown as jest.Mocked<MoviesRepository>;
    const tmdbClient = {
      getGenres: jest.fn(),
    } as unknown as jest.Mocked<TmdbClient>;
    const sessionsService = {
      ensureSelectionReady: jest.fn(),
    } as unknown as jest.Mocked<SessionsService>;
    const service = new MoviesService(
      moviesRepository,
      tmdbClient,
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
    ).rejects.toThrow('Movie loading is not implemented for TMDB yet');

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
  });

  it('does not fetch a movie until selection is ready', async () => {
    const moviesRepository = {} as unknown as jest.Mocked<MoviesRepository>;
    const tmdbClient = {
      getGenres: jest.fn(),
    } as unknown as jest.Mocked<TmdbClient>;
    const sessionsService = {
      ensureSelectionReady: jest
        .fn()
        .mockRejectedValue(
          new Error('Waiting for both participants to set preferences'),
        ),
    } as unknown as jest.Mocked<SessionsService>;
    const service = new MoviesService(
      moviesRepository,
      tmdbClient,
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
  });

  it('returns normalized movie genres', async () => {
    const moviesRepository = {} as unknown as jest.Mocked<MoviesRepository>;
    const tmdbClient = {
      getGenres: jest.fn().mockResolvedValue([
        { id: 35, name: 'комедия' },
        { id: 18, name: ' драма ' },
        { id: 35, name: 'duplicate' },
        { id: 1, name: '' },
        { name: 'empty-id' },
      ]),
    } as unknown as jest.Mocked<TmdbClient>;
    const sessionsService = {} as unknown as jest.Mocked<SessionsService>;
    const service = new MoviesService(
      moviesRepository,
      tmdbClient,
      sessionsService,
    );

    await expect(service.getGenres()).resolves.toEqual({
      genres: [
        { id: 18, name: 'драма' },
        { id: 35, name: 'комедия' },
      ],
    });
  });

  it('caches movie genres between requests', async () => {
    const moviesRepository = {} as unknown as jest.Mocked<MoviesRepository>;
    const getGenres = jest.fn().mockResolvedValue([{ id: 18, name: 'драма' }]);
    const tmdbClient = {
      getGenres,
    } as unknown as jest.Mocked<TmdbClient>;
    const sessionsService = {} as unknown as jest.Mocked<SessionsService>;
    const service = new MoviesService(
      moviesRepository,
      tmdbClient,
      sessionsService,
    );

    await expect(service.getGenres()).resolves.toEqual({
      genres: [{ id: 18, name: 'драма' }],
    });
    await expect(service.getGenres()).resolves.toEqual({
      genres: [{ id: 18, name: 'драма' }],
    });

    expect(getGenres).toHaveBeenCalledTimes(1);
  });
});
