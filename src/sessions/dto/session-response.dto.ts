export interface SessionParticipantResponse {
  id: string;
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
