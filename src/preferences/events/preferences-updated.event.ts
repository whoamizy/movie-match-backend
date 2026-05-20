export const PREFERENCES_UPDATED_EVENT = 'preferences.updated';

export class PreferencesUpdatedEvent {
  constructor(
    public readonly sessionId: string,
    public readonly participantId: string,
  ) {}
}
