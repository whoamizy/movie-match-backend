import {
  ConflictException,
  ForbiddenException,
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
      await this.participantsService.createAnonymous(
        session.id,
        dto.nickname,
        true,
      );

    return {
      session: this.buildSessionResponse(
        session,
        {
          id: participant.id,
          nickname: participant.nickname,
          isCreator: participant.isCreator,
        },
        1,
      ),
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

    if (session.status === SessionStatus.CLOSED) {
      throw new ConflictException('Session is closed');
    }

    const participantsCount =
      await this.participantsRepository.countActiveBySession(session.id);

    if (participantsCount >= 2) {
      throw new ConflictException('Session already has two participants');
    }

    const { participant, token } =
      await this.participantsService.createAnonymous(session.id, dto.nickname);
    const status =
      participantsCount + 1 >= 2 ? SessionStatus.READY : session.status;

    if (status !== session.status) {
      await this.sessionsRepository.updateStatus(session.id, status);
      this.emitSessionUpdated(session.id, status);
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
          isCreator: participant.isCreator,
        },
        participantsCount + 1,
      ),
      participantToken: token,
    };
  }

  async getCurrent(participant: ParticipantContext): Promise<SessionResponse> {
    const session = await this.sessionsRepository.findById(participant.sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const participantsCount =
      await this.participantsRepository.countActiveBySession(
        participant.sessionId,
      );

    return this.buildSessionResponse(session, participant, participantsCount);
  }

  async getState(
    participant: ParticipantContext,
  ): Promise<{ status: SessionStatus; participantsCount: number }> {
    const session = await this.sessionsRepository.findById(participant.sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const participantsCount =
      await this.participantsRepository.countActiveBySession(
        participant.sessionId,
      );

    return {
      status: session.status,
      participantsCount,
    };
  }

  async ensureParticipantInSession(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<void> {
    if (sessionId !== participant.sessionId) {
      throw new NotFoundException('Session not found for participant');
    }

    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (session.status === SessionStatus.CLOSED) {
      throw new ConflictException('Session is closed');
    }

    const storedParticipant = await this.participantsRepository.findById(
      participant.id,
    );
    if (
      !storedParticipant ||
      storedParticipant.sessionId !== sessionId ||
      storedParticipant.leftAt
    ) {
      throw new ConflictException('Participant has left the session');
    }
  }

  async selectFinalMovie(
    sessionId: string,
    participant: ParticipantContext,
    movieId: string,
  ): Promise<void> {
    await this.ensureParticipantInSession(sessionId, participant);
    await this.sessionsRepository.selectFinalMovie(sessionId, movieId);
    this.eventEmitter.emit(
      FINAL_SELECTED_EVENT,
      new FinalSelectedEvent(sessionId, movieId),
    );
  }

  async leave(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<{ status: SessionStatus; participantsCount: number }> {
    if (sessionId !== participant.sessionId) {
      throw new NotFoundException('Session not found for participant');
    }

    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (session.status === SessionStatus.CLOSED) {
      return { status: SessionStatus.CLOSED, participantsCount: 0 };
    }

    const storedParticipant = await this.participantsRepository.findById(
      participant.id,
    );
    if (!storedParticipant || storedParticipant.sessionId !== sessionId) {
      throw new NotFoundException('Participant not found');
    }

    if (!storedParticipant.leftAt) {
      await this.participantsRepository.markLeft(participant.id);
    }

    const activeParticipantsCount =
      await this.participantsRepository.countActiveBySession(sessionId);
    const nextStatus = this.resolveStatusAfterLeave(
      session.status,
      activeParticipantsCount,
    );

    if (nextStatus !== session.status) {
      await this.sessionsRepository.updateStatus(sessionId, nextStatus);
      this.emitSessionUpdated(sessionId, nextStatus);
    }

    return { status: nextStatus, participantsCount: activeParticipantsCount };
  }

  async close(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<{ status: SessionStatus }> {
    if (sessionId !== participant.sessionId) {
      throw new NotFoundException('Session not found for participant');
    }

    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (session.status === SessionStatus.CLOSED) {
      return { status: SessionStatus.CLOSED };
    }

    const storedParticipant = await this.participantsRepository.findById(
      participant.id,
    );
    if (!storedParticipant || storedParticipant.sessionId !== sessionId) {
      throw new NotFoundException('Participant not found');
    }

    if (!storedParticipant.isCreator) {
      throw new ForbiddenException('Only the session creator can close it');
    }

    await this.sessionsRepository.updateStatus(sessionId, SessionStatus.CLOSED);
    this.emitSessionUpdated(sessionId, SessionStatus.CLOSED);

    return { status: SessionStatus.CLOSED };
  }

  async rejoin(participant: ParticipantContext): Promise<ParticipantContext> {
    const session = await this.sessionsRepository.findById(participant.sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (session.status === SessionStatus.CLOSED) {
      throw new ConflictException('Session is closed');
    }

    const storedParticipant = await this.participantsRepository.findById(
      participant.id,
    );
    if (
      !storedParticipant ||
      storedParticipant.sessionId !== participant.sessionId
    ) {
      throw new NotFoundException('Participant not found');
    }

    const activeParticipantsCount =
      await this.participantsRepository.countActiveBySession(session.id);

    if (storedParticipant.leftAt && activeParticipantsCount >= 2) {
      throw new ConflictException('Session already has two participants');
    }

    const activeParticipant = storedParticipant.leftAt
      ? await this.participantsRepository.markActive(storedParticipant.id)
      : storedParticipant;
    const nextActiveParticipantsCount =
      storedParticipant.leftAt
        ? activeParticipantsCount + 1
        : activeParticipantsCount;

    if (
      nextActiveParticipantsCount >= 2 &&
      session.status === SessionStatus.WAITING
    ) {
      await this.sessionsRepository.updateStatus(session.id, SessionStatus.READY);
      this.emitSessionUpdated(session.id, SessionStatus.READY);
    }

    return {
      id: activeParticipant.id,
      sessionId: activeParticipant.sessionId,
      nickname: activeParticipant.nickname,
      isCreator: activeParticipant.isCreator,
      leftAt: activeParticipant.leftAt,
    };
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

  private resolveStatusAfterLeave(
    currentStatus: SessionStatus,
    activeParticipantsCount: number,
  ): SessionStatus {
    if (activeParticipantsCount === 0) {
      return SessionStatus.CLOSED;
    }

    if (activeParticipantsCount < 2) {
      return SessionStatus.WAITING;
    }

    return currentStatus;
  }

  private emitSessionUpdated(sessionId: string, status: SessionStatus): void {
    this.eventEmitter.emit(
      SESSION_UPDATED_EVENT,
      new SessionUpdatedEvent(sessionId, status),
    );
  }

  private buildSessionResponse(
    session: { id: string; inviteCode: string; status: SessionStatus },
    participant: { id: string; nickname: string | null; isCreator: boolean },
    participantsCount: number,
  ): SessionResponse {
    return {
      sessionId: session.id,
      inviteCode: session.inviteCode,
      inviteLink: this.buildInviteLink(session.inviteCode),
      participantsCount,
      status: session.status,
      participant: {
        id: participant.id,
        nickname: participant.nickname,
        isCreator: participant.isCreator,
      },
    };
  }
}
