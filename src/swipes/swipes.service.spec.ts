import { EventEmitter2 } from '@nestjs/event-emitter';
import { SwipeDecision } from '@prisma/client';
import { MatchesService } from '../matches/matches.service';
import { MoviesService } from '../movies/movies.service';
import { SessionsService } from '../sessions/sessions.service';
import { SwipeDecisionDto } from './dto/create-swipe.dto';
import { SwipesRepository } from './swipes.repository';
import { SwipesService } from './swipes.service';

describe('SwipesService', () => {
  it('returns the matched movie created by a like swipe', async () => {
    const swipesRepository = {
      create: jest.fn().mockResolvedValue({
        id: 'swipe-1',
        sessionId: 'session-1',
        participantId: 'participant-1',
        movieId: 'movie-1',
        decision: SwipeDecision.LIKE,
        createdAt: new Date(),
      }),
    } as unknown as jest.Mocked<SwipesRepository>;
    const sessionsService = {
      ensureSelectionReady: jest.fn(),
    } as unknown as jest.Mocked<SessionsService>;
    const movie = {
      id: 'movie-1',
      poiskinoId: 'pk-1',
      title: 'Heat',
      originalTitle: null,
      description: null,
      posterUrl: null,
      rating: 8.2,
      releaseYear: 1995,
      durationMinutes: 170,
      genreIds: [80],
      genres: ['crime'],
      payload: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const moviesService = {
      ensureMovieExists: jest.fn().mockResolvedValue(movie),
      clearCurrentMovie: jest.fn(),
    } as unknown as jest.Mocked<MoviesService>;
    const matchesService = {
      createIfBothLiked: jest.fn().mockResolvedValue({
        id: 'movie-1',
        poiskinoId: 'pk-1',
        title: 'Heat',
        originalTitle: null,
        description: null,
        posterUrl: null,
        rating: 8.2,
        releaseYear: 1995,
        durationMinutes: 170,
        genres: ['crime'],
      }),
    } as unknown as jest.Mocked<MatchesService>;
    const eventEmitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new SwipesService(
      swipesRepository,
      sessionsService,
      moviesService,
      matchesService,
      eventEmitter,
    );

    const result = await service.create(
      'session-1',
      {
        id: 'participant-1',
        sessionId: 'session-1',
        isCreator: false,
        leftAt: null,
      },
      { movieId: 'movie-1', decision: SwipeDecisionDto.LIKE },
    );

    expect(swipesRepository.create.mock.calls[0]?.[0]).toEqual({
      sessionId: 'session-1',
      participantId: 'participant-1',
      movieId: 'movie-1',
      decision: SwipeDecision.LIKE,
    });
    expect(sessionsService.ensureSelectionReady.mock.calls[0]).toEqual([
      'session-1',
      expect.objectContaining({ id: 'participant-1' }),
    ]);
    expect(result).toEqual({
      matchedMovie: {
        id: 'movie-1',
        poiskinoId: 'pk-1',
        title: 'Heat',
        originalTitle: null,
        description: null,
        posterUrl: null,
        rating: 8.2,
        releaseYear: 1995,
        durationMinutes: 170,
        genres: ['crime'],
      },
      swipeId: 'swipe-1',
    });
    expect(matchesService.createIfBothLiked.mock.calls[0]).toEqual([
      'session-1',
      movie,
    ]);
    expect(moviesService.clearCurrentMovie.mock.calls[0]).toEqual([
      'session-1',
      'participant-1',
    ]);
  });

  it('does not check for a match after a dislike swipe', async () => {
    const swipesRepository = {
      create: jest.fn().mockResolvedValue({
        id: 'swipe-1',
        sessionId: 'session-1',
        participantId: 'participant-1',
        movieId: 'movie-1',
        decision: SwipeDecision.DISLIKE,
        createdAt: new Date(),
      }),
    } as unknown as jest.Mocked<SwipesRepository>;
    const sessionsService = {
      ensureSelectionReady: jest.fn(),
    } as unknown as jest.Mocked<SessionsService>;
    const movie = {
      id: 'movie-1',
      poiskinoId: 'pk-1',
      title: 'Heat',
      originalTitle: null,
      description: null,
      posterUrl: null,
      rating: 8.2,
      releaseYear: 1995,
      durationMinutes: 170,
      genreIds: [80],
      genres: ['crime'],
      payload: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const moviesService = {
      ensureMovieExists: jest.fn().mockResolvedValue(movie),
      clearCurrentMovie: jest.fn(),
    } as unknown as jest.Mocked<MoviesService>;
    const matchesService = {
      createIfBothLiked: jest.fn(),
    } as unknown as jest.Mocked<MatchesService>;
    const eventEmitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new SwipesService(
      swipesRepository,
      sessionsService,
      moviesService,
      matchesService,
      eventEmitter,
    );

    const result = await service.create(
      'session-1',
      {
        id: 'participant-1',
        sessionId: 'session-1',
        isCreator: false,
        leftAt: null,
      },
      { movieId: 'movie-1', decision: SwipeDecisionDto.DISLIKE },
    );

    expect(result).toEqual({ matchedMovie: null, swipeId: 'swipe-1' });
    expect(matchesService.createIfBothLiked.mock.calls).toHaveLength(0);
  });

  it('returns no matched movie when a like does not complete the session', async () => {
    const swipesRepository = {
      create: jest.fn().mockResolvedValue({
        id: 'swipe-1',
        sessionId: 'session-1',
        participantId: 'participant-1',
        movieId: 'movie-1',
        decision: SwipeDecision.LIKE,
        createdAt: new Date(),
      }),
    } as unknown as jest.Mocked<SwipesRepository>;
    const sessionsService = {
      ensureSelectionReady: jest.fn(),
    } as unknown as jest.Mocked<SessionsService>;
    const movie = {
      id: 'movie-1',
      poiskinoId: 'pk-1',
      title: 'Heat',
      originalTitle: null,
      description: null,
      posterUrl: null,
      rating: 8.2,
      releaseYear: 1995,
      durationMinutes: 170,
      genreIds: [80],
      genres: ['crime'],
      payload: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const moviesService = {
      ensureMovieExists: jest.fn().mockResolvedValue(movie),
      clearCurrentMovie: jest.fn(),
    } as unknown as jest.Mocked<MoviesService>;
    const matchesService = {
      createIfBothLiked: jest.fn().mockResolvedValue(null),
    } as unknown as jest.Mocked<MatchesService>;
    const eventEmitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new SwipesService(
      swipesRepository,
      sessionsService,
      moviesService,
      matchesService,
      eventEmitter,
    );

    const result = await service.create(
      'session-1',
      {
        id: 'participant-1',
        sessionId: 'session-1',
        isCreator: false,
        leftAt: null,
      },
      { movieId: 'movie-1', decision: SwipeDecisionDto.LIKE },
    );

    expect(result).toEqual({ matchedMovie: null, swipeId: 'swipe-1' });
    expect(matchesService.createIfBothLiked.mock.calls).toHaveLength(1);
  });
});
