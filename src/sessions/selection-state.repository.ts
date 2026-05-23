import { Injectable } from '@nestjs/common';
import { Movie, SessionPreference } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SelectionStateRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPreferencesByParticipant(
    sessionId: string,
    participantId: string,
  ): Promise<SessionPreference | null> {
    return this.prisma.sessionPreference.findFirst({
      where: {
        sessionId,
        participantId,
      },
    });
  }

  async countActiveParticipantsWithPreferences(
    sessionId: string,
  ): Promise<number> {
    return this.prisma.sessionPreference.count({
      where: {
        sessionId,
        participant: {
          leftAt: null,
        },
      },
    });
  }

  async findFinalMovie(movieId: string): Promise<Movie | null> {
    return this.prisma.movie.findUnique({
      where: { id: movieId },
    });
  }
}
