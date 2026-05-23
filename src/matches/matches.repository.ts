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
    const result = await this.prisma.session.updateMany({
      where: {
        id: sessionId,
        finalMovieId: null,
        status: {
          in: [SessionStatus.READY, SessionStatus.IN_PROGRESS],
        },
      },
      data: {
        finalMovieId: movieId,
        status: SessionStatus.COMPLETED,
      },
    });

    return result.count === 1;
  }
}
