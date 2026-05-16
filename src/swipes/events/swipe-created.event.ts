export const SWIPE_CREATED_EVENT = 'swipe.created';

export class SwipeCreatedEvent {
  constructor(
    public readonly sessionId: string,
    public readonly participantId: string,
    public readonly movieId: string,
    public readonly decision: string,
  ) {}
}
