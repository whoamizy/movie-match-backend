import { SessionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SessionsRepository } from './sessions.repository';

describe('SessionsRepository', () => {
  it('removes all selection data when an unmatched session is closed', async () => {
    const { repository, tx } = createRepository(null);

    await repository.closeWithCleanup('session-1');

    expect(tx.session.update).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      data: { status: SessionStatus.CLOSED },
    });
    expect(tx.sessionDeckMovie.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
    expect(tx.participantMovieCursor.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
    expect(tx.swipe.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
    expect(tx.sessionPreference.deleteMany).toHaveBeenCalledWith({
      where: { sessionId: 'session-1' },
    });
  });

  it('preserves history when a matched session is later closed', async () => {
    const { repository, tx } = createRepository('movie-1');

    await repository.closeWithCleanup('session-1');

    expect(tx.sessionDeckMovie.deleteMany).toHaveBeenCalled();
    expect(tx.participantMovieCursor.deleteMany).toHaveBeenCalled();
    expect(tx.swipe.deleteMany).not.toHaveBeenCalled();
    expect(tx.sessionPreference.deleteMany).not.toHaveBeenCalled();
  });
});

function createRepository(finalMovieId: string | null) {
  const tx = {
    session: {
      update: jest.fn().mockResolvedValue({
        id: 'session-1',
        inviteCode: 'abc',
        status: SessionStatus.CLOSED,
        finalMovieId,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    },
    sessionDeckMovie: {
      deleteMany: jest.fn(),
    },
    participantMovieCursor: {
      deleteMany: jest.fn(),
    },
    swipe: {
      deleteMany: jest.fn(),
    },
    sessionPreference: {
      deleteMany: jest.fn(),
    },
  };
  const prisma = {
    $transaction: jest.fn(
      async (callback: (client: typeof tx) => Promise<void>) => callback(tx),
    ),
  } as unknown as PrismaService;

  return {
    repository: new SessionsRepository(prisma),
    tx,
  };
}
