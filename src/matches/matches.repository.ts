import { Injectable } from '@nestjs/common';
import { SessionStatus, SwipeDecision } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MatchesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countLikes(sessionId: string, movieId: string): Promise<number> {
    return this.prisma.swipe.count({
      where: {
        sessionId,
        movieId,
        decision: SwipeDecision.LIKE,
      },
    });
  }

  async completeWithFirstMatch(
    sessionId: string,
    movieId: string,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.session.updateMany({
        where: {
          id: sessionId,
          finalMovieId: null,
          status: SessionStatus.READY,
        },
        data: {
          finalMovieId: movieId,
          status: SessionStatus.COMPLETED,
        },
      });

      if (result.count !== 1) {
        return false;
      }

      await tx.sessionDeckMovie.deleteMany({ where: { sessionId } });
      await tx.participantMovieCursor.deleteMany({ where: { sessionId } });

      return true;
    });
  }
}
