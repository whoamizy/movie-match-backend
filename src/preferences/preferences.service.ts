import { Injectable } from '@nestjs/common';
import { SessionPreference } from '@prisma/client';
import { ParticipantContext } from '../common/types/participant-context.type';
import { SessionsService } from '../sessions/sessions.service';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { PreferencesRepository } from './preferences.repository';

@Injectable()
export class PreferencesService {
  constructor(
    private readonly preferencesRepository: PreferencesRepository,
    private readonly sessionsService: SessionsService,
  ) {}

  async update(
    sessionId: string,
    participant: ParticipantContext,
    dto: UpdatePreferencesDto,
  ): Promise<SessionPreference> {
    await this.sessionsService.ensureParticipantInSession(
      sessionId,
      participant.sessionId,
    );
    const preferences = await this.preferencesRepository.upsert(
      sessionId,
      participant.id,
      dto,
    );

    return preferences;
  }
}
