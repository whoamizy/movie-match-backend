export interface SessionParticipantResponse {
  id: string;
  nickname: string | null;
}

export interface SessionResponse {
  sessionId: string;
  inviteCode: string;
  inviteLink: string;
  status: string;
  participant: SessionParticipantResponse;
}

export interface AuthenticatedSessionResponse {
  session: SessionResponse;
  participantToken: string;
}
