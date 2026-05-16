import { Injectable } from '@nestjs/common';
import { Match, SwipeDecision } from '@prisma/client';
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

  async create(sessionId: string, movieId: string): Promise<Match> {
    return this.prisma.match.upsert({
      where: {
        sessionId_movieId: {
          sessionId,
          movieId,
        },
      },
      update: {},
      create: {
        sessionId,
        movieId,
      },
    });
  }

  async findBySession(sessionId: string): Promise<Array<Match & { movie: NonNullable<unknown> }>> {
    return this.prisma.match.findMany({
      where: { sessionId },
      include: { movie: true },
      orderBy: { createdAt: 'asc' },
    });
  }
}
