import { Injectable } from '@nestjs/common';
import { Match, Movie, SessionPreference } from '@prisma/client';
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

  async findFirstMatchBySession(
    sessionId: string,
  ): Promise<(Match & { movie: Movie }) | null> {
    return this.prisma.match.findFirst({
      where: { sessionId },
      include: { movie: true },
      orderBy: { createdAt: 'asc' },
    });
  }
}
