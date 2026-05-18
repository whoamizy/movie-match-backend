export interface ParticipantContext {
  id: string;
  sessionId: string;
  nickname: string | null;
  isCreator: boolean;
  leftAt: Date | null;
}
