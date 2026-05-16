import { Injectable } from '@nestjs/common';
import { SessionPreference } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';

@Injectable()
export class PreferencesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsert(
    sessionId: string,
    participantId: string,
    dto: UpdatePreferencesDto,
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
}
