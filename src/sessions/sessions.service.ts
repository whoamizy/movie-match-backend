import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomBytes } from 'node:crypto';
import { SessionStatus } from '@prisma/client';
import { ParticipantContext } from '../common/types/participant-context.type';
import { ParticipantsRepository } from '../participants/participants.repository';
import { ParticipantsService } from '../participants/participants.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { JoinSessionDto } from './dto/join-session.dto';
import {
  AuthenticatedSessionResponse,
  SessionResponse,
} from './dto/session-response.dto';
import {
  FINAL_SELECTED_EVENT,
  FinalSelectedEvent,
} from './events/final-selected.event';
import {
  SESSION_UPDATED_EVENT,
  SessionUpdatedEvent,
} from './events/session-updated.event';
import { SessionsRepository } from './sessions.repository';

@Injectable()
export class SessionsService {
  constructor(
    private readonly sessionsRepository: SessionsRepository,
    private readonly participantsRepository: ParticipantsRepository,
    private readonly participantsService: ParticipantsService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(dto: CreateSessionDto): Promise<AuthenticatedSessionResponse> {
    const session = await this.sessionsRepository.create(
      await this.generateInviteCode(),
    );
    const { participant, token } =
      await this.participantsService.createAnonymous(session.id, dto.nickname);

    return {
      session: this.buildSessionResponse(session, {
        id: participant.id,
        nickname: participant.nickname,
      }),
      participantToken: token,
    };
  }

  async join(
    inviteCode: string,
    dto: JoinSessionDto,
  ): Promise<AuthenticatedSessionResponse> {
    const session = await this.sessionsRepository.findByInviteCode(inviteCode);

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const participantsCount = await this.participantsRepository.countBySession(
      session.id,
    );

    if (participantsCount >= 2) {
      throw new ConflictException('Session already has two participants');
    }

    const { participant, token } =
      await this.participantsService.createAnonymous(session.id, dto.nickname);
    const status =
      participantsCount + 1 >= 2 ? SessionStatus.READY : session.status;

    if (status !== session.status) {
      await this.sessionsRepository.updateStatus(session.id, status);
      this.eventEmitter.emit(
        SESSION_UPDATED_EVENT,
        new SessionUpdatedEvent(session.id, status),
      );
    }

    return {
      session: this.buildSessionResponse(
        {
          ...session,
          status,
        },
        {
          id: participant.id,
          nickname: participant.nickname,
        },
      ),
      participantToken: token,
    };
  }

  async getCurrent(participant: ParticipantContext): Promise<SessionResponse> {
    const session = await this.sessionsRepository.findById(participant.sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    return this.buildSessionResponse(session, participant);
  }

  async getState(
    participant: ParticipantContext,
  ): Promise<{ status: SessionStatus; participantsCount: number }> {
    const session = await this.sessionsRepository.findById(participant.sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const participantsCount = await this.participantsRepository.countBySession(
      participant.sessionId,
    );

    return {
      status: session.status,
      participantsCount,
    };
  }

  async ensureParticipantInSession(
    sessionId: string,
    participantSessionId: string,
  ): Promise<void> {
    if (sessionId !== participantSessionId) {
      throw new NotFoundException('Session not found for participant');
    }

    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }
  }

  async selectFinalMovie(
    sessionId: string,
    participantSessionId: string,
    movieId: string,
  ): Promise<void> {
    await this.ensureParticipantInSession(sessionId, participantSessionId);
    await this.sessionsRepository.selectFinalMovie(sessionId, movieId);
    this.eventEmitter.emit(
      FINAL_SELECTED_EVENT,
      new FinalSelectedEvent(sessionId, movieId),
    );
  }

  private async generateInviteCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const inviteCode = randomBytes(5).toString('base64url');
      const existing = await this.sessionsRepository.findByInviteCode(inviteCode);
      if (!existing) {
        return inviteCode;
      }
    }

    throw new ConflictException('Could not generate unique invite code');
  }

  private buildInviteLink(inviteCode: string): string {
    const frontendOrigin =
      this.configService.get<string>('app.frontendOrigin') ??
      'http://localhost:3000';
    return `${frontendOrigin.replace(/\/$/, '')}/join/${inviteCode}`;
  }

  private buildSessionResponse(
    session: { id: string; inviteCode: string; status: SessionStatus },
    participant: { id: string; nickname: string | null },
  ): SessionResponse {
    return {
      sessionId: session.id,
      inviteCode: session.inviteCode,
      inviteLink: this.buildInviteLink(session.inviteCode),
      status: session.status,
      participant: {
        id: participant.id,
        nickname: participant.nickname,
      },
    };
  }
}
