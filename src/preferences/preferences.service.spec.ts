import { PreferencesService } from './preferences.service';
import { PreferencesRepository } from './preferences.repository';
import { SessionsService } from '../sessions/sessions.service';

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
    } as unknown as jest.Mocked<SessionsService>;
    const service = new PreferencesService(
      preferencesRepository,
      sessionsService,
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
  });
});
