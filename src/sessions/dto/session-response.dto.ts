export interface SessionParticipantResponse {
  id: string;
  nickname: string | null;
  isCreator: boolean;
}

export interface SessionResponse {
  sessionId: string;
  inviteCode: string;
  inviteLink: string;
  participantsCount: number;
  status: string;
  participant: SessionParticipantResponse;
}

export interface AuthenticatedSessionResponse {
  session: SessionResponse;
  participantToken?: string;
}
