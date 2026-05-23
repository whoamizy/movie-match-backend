export interface ParticipantContext {
  id: string;
  sessionId: string;
  isCreator: boolean;
  leftAt: Date | null;
}
