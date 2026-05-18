import { SessionStatus } from '@prisma/client';
import { IsEnum, IsString, IsUUID } from 'class-validator';
import { SwipeDecisionDto } from '../../swipes/dto/create-swipe.dto';

export class JoinSessionPayload {
  @IsString()
  participantToken: string;
}

export class SwipeCreatePayload {
  @IsUUID()
  movieId: string;

  @IsEnum(SwipeDecisionDto)
  decision: SwipeDecisionDto;
}

export class FinalSelectPayload {
  @IsUUID()
  movieId: string;
}

export interface SessionStatePayload {
  status: SessionStatus;
  participantsCount: number;
}

export interface SessionUpdatedPayload {
  status: SessionStatus;
}

export interface SessionReadyPayload {
  status: SessionStatus;
}

export interface ParticipantJoinedPayload {
  participantId: string;
  participantsCount: number;
}

export interface ParticipantLeftPayload {
  participantId: string;
  participantsCount: number;
}
