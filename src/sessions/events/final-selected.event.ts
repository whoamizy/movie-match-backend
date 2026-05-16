export const FINAL_SELECTED_EVENT = 'final.selected';

export class FinalSelectedEvent {
  constructor(
    public readonly sessionId: string,
    public readonly movieId: string,
  ) {}
}
