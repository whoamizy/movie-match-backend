import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SessionPreference } from '@prisma/client';
import { ParticipantContext } from '../common/types/participant-context.type';
import { SessionsService } from '../sessions/sessions.service';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import {
  PREFERENCES_UPDATED_EVENT,
  PreferencesUpdatedEvent,
} from './events/preferences-updated.event';
import {
  SELECTION_READY_EVENT,
  SelectionReadyEvent,
} from './events/selection-ready.event';
import {
  PreferencesPersistenceInput,
  PreferencesRepository,
} from './preferences.repository';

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
      participant,
    );
    const preferences = await this.preferencesRepository.upsert(
      sessionId,
      participant.id,
      this.toPersistenceInput(dto),
    );
    this.eventEmitter.emit(
      PREFERENCES_UPDATED_EVENT,
      new PreferencesUpdatedEvent(sessionId, participant.id),
    );

    if (await this.sessionsService.isSelectionReady(sessionId)) {
      this.eventEmitter.emit(
        SELECTION_READY_EVENT,
        new SelectionReadyEvent(sessionId),
      );
    }

    return preferences;
  }

  private toPersistenceInput(
    dto: UpdatePreferencesDto,
  ): PreferencesPersistenceInput {
    return {
      genres: dto.genres.map((genre) => genre.name),
      minRating: dto.minRating,
      releaseYearFrom: dto.releaseYearFrom,
      releaseYearTo: dto.releaseYearTo,
    };
  }
}
