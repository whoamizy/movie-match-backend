import { SessionStatus } from '@prisma/client';

export const PARTICIPANT_LEFT_EVENT = 'participant.left';

export class ParticipantLeftEvent {
  constructor(
    public readonly sessionId: string,
    public readonly participantId: string,
    public readonly status: SessionStatus,
    public readonly participantsCount: number,
  ) {}
}
