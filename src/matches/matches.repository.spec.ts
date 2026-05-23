import { MatchesRepository } from './matches.repository';
import { PrismaService } from '../prisma/prisma.service';

describe('MatchesRepository', () => {
  it('completes the first match and removes technical selection data', async () => {
    const { repository, tx } = createRepository();
    tx.session.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      repository.completeWithFirstMatch('session-1', 'movie-1'),
    ).resolves.toBe(true);

    expect(tx.session.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'session-1',
        finalMovieId: null,
        status: 'READY',
      },
      data: {
        finalMovieId: 'movie-1',
        status: 'COMPLETED',
      },
    });
    expect(tx.sessionDeckMovie.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
    expect(tx.participantMovieCursor.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
  });

  it('does not clean up when another request already completed the session', async () => {
    const { repository, tx } = createRepository();
    tx.session.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      repository.completeWithFirstMatch('session-1', 'movie-1'),
    ).resolves.toBe(false);

    expect(tx.sessionDeckMovie.deleteMany).not.toHaveBeenCalled();
    expect(tx.participantMovieCursor.deleteMany).not.toHaveBeenCalled();
  });
});

function createRepository() {
  const tx = {
    session: {
      updateMany: jest.fn(),
    },
    sessionDeckMovie: {
      deleteMany: jest.fn(),
    },
    participantMovieCursor: {
      deleteMany: jest.fn(),
    },
  };
  const prisma = {
    $transaction: jest.fn(
      async (callback: (client: typeof tx) => Promise<boolean>) => callback(tx),
    ),
  } as unknown as PrismaService;

  return {
    repository: new MatchesRepository(prisma),
    tx,
  };
}
