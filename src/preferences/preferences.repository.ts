import { Injectable } from '@nestjs/common';
import { SessionPreference } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface PreferencesPersistenceInput {
  genreIds: number[];
  excludedGenreIds: number[];
  minRating?: number;
  releaseYearFrom?: number;
}

@Injectable()
export class PreferencesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsert(
    sessionId: string,
    participantId: string,
    dto: PreferencesPersistenceInput,
  ): Promise<SessionPreference> {
    return this.prisma.sessionPreference.upsert({
      where: { participantId },
      update: dto,
      create: {
        ...dto,
        sessionId,
        participantId,
      },
    });
  }

  async findBySession(sessionId: string): Promise<SessionPreference[]> {
    return this.prisma.sessionPreference.findMany({ where: { sessionId } });
  }

  async findActiveBySession(sessionId: string): Promise<SessionPreference[]> {
    return this.prisma.sessionPreference.findMany({
      where: {
        sessionId,
        participant: {
          leftAt: null,
        },
      },
    });
  }
}
