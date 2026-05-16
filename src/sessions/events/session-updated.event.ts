export const SESSION_UPDATED_EVENT = 'session.updated';

export class SessionUpdatedEvent {
  constructor(
    public readonly sessionId: string,
    public readonly status: string,
  ) {}
}
