import { EventEmitter2 } from '@nestjs/event-emitter';
import { Movie } from '@prisma/client';
import { MoviesService } from '../movies/movies.service';
import { MATCH_CREATED_EVENT } from './events/match-created.event';
import { MatchesRepository } from './matches.repository';
import { MatchesService } from './matches.service';

const movie = {
  id: 'movie-1',
  poiskinoId: 'pk-1',
  title: 'Схватка',
  originalTitle: 'Heat',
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
} satisfies Movie;
const card = {
  id: 'movie-1',
  poiskinoId: 'pk-1',
  title: 'Схватка',
  originalTitle: 'Heat',
  description: null,
  posterUrl: null,
  rating: 8.2,
  releaseYear: 1995,
  durationMinutes: 170,
  genres: ['crime'],
};

describe('MatchesService', () => {
  it('completes the session and emits the first shared like as its result', async () => {
    const { service, repository, eventEmitter } = createService();
    repository.countLikes.mockResolvedValue(2);
    repository.completeWithFirstMatch.mockResolvedValue(true);

    await expect(service.createIfBothLiked('session-1', movie)).resolves.toEqual(
      card,
    );

    expect(repository.completeWithFirstMatch.mock.calls[0]).toEqual([
      'session-1',
      'movie-1',
    ]);
    expect(eventEmitter.emit.mock.calls[0]).toEqual([
      MATCH_CREATED_EVENT,
      expect.objectContaining({ sessionId: 'session-1', movie: card }),
    ]);
  });

  it('does not emit another result when a concurrent match has already won', async () => {
    const { service, repository, eventEmitter } = createService();
    repository.countLikes.mockResolvedValue(2);
    repository.completeWithFirstMatch.mockResolvedValue(false);

    await expect(service.createIfBothLiked('session-1', movie)).resolves.toBeNull();

    expect(eventEmitter.emit.mock.calls).toHaveLength(0);
  });

  it('does not complete a session until two likes exist', async () => {
    const { service, repository } = createService();
    repository.countLikes.mockResolvedValue(1);

    await expect(service.createIfBothLiked('session-1', movie)).resolves.toBeNull();

    expect(repository.completeWithFirstMatch.mock.calls).toHaveLength(0);
  });
});

function createService() {
  const repository = {
    countLikes: jest.fn(),
    completeWithFirstMatch: jest.fn(),
  } as unknown as jest.Mocked<MatchesRepository>;
  const moviesService = {
    toCard: jest.fn().mockReturnValue(card),
  } as unknown as jest.Mocked<MoviesService>;
  const eventEmitter = {
    emit: jest.fn(),
  } as unknown as jest.Mocked<EventEmitter2>;

  return {
    service: new MatchesService(repository, moviesService, eventEmitter),
    repository,
    eventEmitter,
  };
}
