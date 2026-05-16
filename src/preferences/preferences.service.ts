import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SessionPreference } from '@prisma/client';
import { ParticipantContext } from '../common/types/participant-context.type';
import {
  SESSION_UPDATED_EVENT,
  SessionUpdatedEvent,
} from '../sessions/events/session-updated.event';
import { SessionsService } from '../sessions/sessions.service';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { PreferencesRepository } from './preferences.repository';

@Injectable()
export class PreferencesService {
  constructor(
    private readonly preferencesRepository: PreferencesRepository,
    private readonly sessionsService: SessionsService,
    private readonly eventEmitter: EventEmitter2,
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

    this.eventEmitter.emit(
      SESSION_UPDATED_EVENT,
      new SessionUpdatedEvent(sessionId, 'PREFERENCES_UPDATED'),
    );

    return preferences;
  }
}
