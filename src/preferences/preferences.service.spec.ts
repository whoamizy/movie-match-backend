import { PreferencesService } from './preferences.service';
import { PreferencesRepository } from './preferences.repository';
import { SessionsService } from '../sessions/sessions.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PREFERENCES_UPDATED_EVENT } from './events/preferences-updated.event';
import { SELECTION_READY_EVENT } from './events/selection-ready.event';

describe('PreferencesService', () => {
  it('stores genre names from genre objects', async () => {
    const preferences = {
      id: 'preferences-1',
      sessionId: 'session-1',
      participantId: 'participant-1',
      genres: ['драма'],
      minRating: 7,
      releaseYearFrom: null,
      releaseYearTo: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const upsert = jest.fn().mockResolvedValue(preferences);
    const preferencesRepository = {
      upsert,
    } as unknown as jest.Mocked<PreferencesRepository>;
    const sessionsService = {
      ensureParticipantInSession: jest.fn(),
      isSelectionReady: jest.fn().mockResolvedValue(true),
    } as unknown as jest.Mocked<SessionsService>;
    const eventEmitter = {
      emit: jest.fn(),
    } as unknown as jest.Mocked<EventEmitter2>;
    const service = new PreferencesService(
      preferencesRepository,
      sessionsService,
      eventEmitter,
    );

    await service.update(
      'session-1',
      {
        id: 'participant-1',
        sessionId: 'session-1',
        nickname: null,
        isCreator: false,
        leftAt: null,
      },
      {
        genres: [{ name: 'драма', slug: 'drama' }],
        minRating: 7,
      },
    );

    expect(upsert).toHaveBeenCalledWith(
      'session-1',
      'participant-1',
      {
        genres: ['драма'],
        minRating: 7,
        releaseYearFrom: undefined,
        releaseYearTo: undefined,
      },
    );
    expect(eventEmitter.emit.mock.calls[0]).toEqual([
      PREFERENCES_UPDATED_EVENT,
      expect.objectContaining({
        sessionId: 'session-1',
        participantId: 'participant-1',
      }),
    ]);
    expect(eventEmitter.emit.mock.calls[1]).toEqual([
      SELECTION_READY_EVENT,
      expect.objectContaining({
        sessionId: 'session-1',
      }),
    ]);
  });
});
