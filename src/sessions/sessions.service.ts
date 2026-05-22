import {
  ConflictException,
  Injectable,
  OnModuleDestroy,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomBytes } from 'node:crypto';
import { Movie, SessionStatus } from '@prisma/client';
import { MovieCard } from '../common/types/movie-card.type';
import { ParticipantContext } from '../common/types/participant-context.type';
import { hasRussianTitle } from '../movies/movie-title.util';
import { ParticipantsRepository } from '../participants/participants.repository';
import { ParticipantsService } from '../participants/participants.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { JoinSessionDto } from './dto/join-session.dto';
import {
  SelectionPreferencesResponse,
  SelectionStage,
  SelectionStateResponse,
} from './dto/selection-state-response.dto';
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
import { SelectionStateRepository } from './selection-state.repository';
import { SessionsRepository } from './sessions.repository';

@Injectable()
export class SessionsService implements OnModuleDestroy {
  private readonly closeTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private readonly closeDelayMs = 30_000;

  constructor(
    private readonly sessionsRepository: SessionsRepository,
    private readonly participantsRepository: ParticipantsRepository,
    private readonly participantsService: ParticipantsService,
    private readonly selectionStateRepository: SelectionStateRepository,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  onModuleDestroy(): void {
    for (const timer of this.closeTimers.values()) {
      clearTimeout(timer);
    }
    this.closeTimers.clear();
  }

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
    participantToken?: string,
  ): Promise<AuthenticatedSessionResponse> {
    const session = await this.sessionsRepository.findByInviteCode(inviteCode);

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (session.status === SessionStatus.CLOSED) {
      throw new ConflictException('Session is closed');
    }

    const existingParticipant = await this.getRejoinParticipant(
      participantToken,
      session.id,
    );
    if (existingParticipant) {
      const rejoinedParticipant = await this.rejoin(existingParticipant);
      const state = await this.getState(rejoinedParticipant);

      return {
        session: this.buildSessionResponse(
          {
            ...session,
            status: state.status,
          },
          rejoinedParticipant,
          state.participantsCount,
        ),
      };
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
    const session = await this.sessionsRepository.findById(
      participant.sessionId,
    );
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
    return this.getStateBySessionId(participant.sessionId);
  }

  async getStateBySessionId(
    sessionId: string,
  ): Promise<{ status: SessionStatus; participantsCount: number }> {
    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const participantsCount =
      await this.participantsRepository.countActiveBySession(sessionId);

    return {
      status: session.status,
      participantsCount,
    };
  }

  async getSelectionState(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<SelectionStateResponse> {
    if (sessionId !== participant.sessionId) {
      throw new NotFoundException('Session not found for participant');
    }

    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    const [participantsCount, preferences] = await Promise.all([
      this.participantsRepository.countActiveBySession(sessionId),
      this.selectionStateRepository.findPreferencesByParticipant(
        sessionId,
        participant.id,
      ),
    ]);

    if (
      session.status === SessionStatus.COMPLETED ||
      session.status === SessionStatus.CLOSED
    ) {
      return {
        stage: SelectionStage.FINISHED,
        preferences: preferences
          ? this.buildSelectionPreferencesResponse(preferences)
          : null,
        matchedMovie: null,
      };
    }

    if (
      participantsCount < 2 ||
      (session.status !== SessionStatus.READY &&
        session.status !== SessionStatus.IN_PROGRESS)
    ) {
      return {
        stage: SelectionStage.WAITING,
        preferences: preferences
          ? this.buildSelectionPreferencesResponse(preferences)
          : null,
        matchedMovie: null,
      };
    }

    if (!preferences) {
      return {
        stage: SelectionStage.FILTERS,
        preferences: null,
        matchedMovie: null,
      };
    }

    const activePreferencesCount =
      await this.selectionStateRepository.countActiveParticipantsWithPreferences(
        sessionId,
      );
    if (activePreferencesCount < participantsCount) {
      return {
        stage: SelectionStage.WAITING_PARTNER_FILTERS,
        preferences: this.buildSelectionPreferencesResponse(preferences),
        matchedMovie: null,
      };
    }

    const matchesCount = await this.sessionsRepository.countMatches(sessionId);
    if (matchesCount > 0) {
      const match =
        await this.selectionStateRepository.findFirstMatchBySession(sessionId);

      return {
        stage: SelectionStage.MATCHED,
        preferences: this.buildSelectionPreferencesResponse(preferences),
        matchedMovie:
          match?.movie && hasRussianTitle(match.movie.title)
            ? this.buildMovieCard(match.movie)
            : null,
      };
    }

    return {
      stage: SelectionStage.CHOOSING,
      preferences: this.buildSelectionPreferencesResponse(preferences),
      matchedMovie: null,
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

  async ensureSelectionReady(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<void> {
    await this.ensureParticipantInSession(sessionId, participant);

    const selectionState = await this.getSelectionState(sessionId, participant);
    if (
      selectionState.stage === SelectionStage.CHOOSING ||
      selectionState.stage === SelectionStage.MATCHED
    ) {
      return;
    }

    throw new ConflictException(
      'Waiting for both participants to set preferences',
    );
  }

  async isSelectionReady(sessionId: string): Promise<boolean> {
    const session = await this.sessionsRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }

    if (
      session.status !== SessionStatus.READY &&
      session.status !== SessionStatus.IN_PROGRESS
    ) {
      return false;
    }

    const [participantsCount, activePreferencesCount] = await Promise.all([
      this.participantsRepository.countActiveBySession(sessionId),
      this.selectionStateRepository.countActiveParticipantsWithPreferences(
        sessionId,
      ),
    ]);

    return (
      participantsCount >= 2 && activePreferencesCount >= participantsCount
    );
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

    if (activeParticipantsCount === 0) {
      this.scheduleCloseIfEmpty(sessionId);
    } else {
      this.cancelPendingClose(sessionId);
    }

    return { status: nextStatus, participantsCount: activeParticipantsCount };
  }

  async rejoin(participant: ParticipantContext): Promise<ParticipantContext> {
    const session = await this.sessionsRepository.findById(
      participant.sessionId,
    );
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

    this.cancelPendingClose(session.id);

    const activeParticipant = storedParticipant.leftAt
      ? await this.participantsRepository.markActive(storedParticipant.id)
      : storedParticipant;
    const nextActiveParticipantsCount = storedParticipant.leftAt
      ? activeParticipantsCount + 1
      : activeParticipantsCount;

    if (
      nextActiveParticipantsCount >= 2 &&
      session.status === SessionStatus.WAITING
    ) {
      await this.sessionsRepository.updateStatus(
        session.id,
        SessionStatus.READY,
      );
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
      const existing =
        await this.sessionsRepository.findByInviteCode(inviteCode);
      if (!existing) {
        return inviteCode;
      }
    }

    throw new ConflictException('Could not generate unique invite code');
  }

  private async getRejoinParticipant(
    participantToken: string | undefined,
    sessionId: string,
  ): Promise<ParticipantContext | null> {
    if (!participantToken) {
      return null;
    }

    try {
      const participant =
        await this.participantsService.validateToken(participantToken);

      return participant.sessionId === sessionId ? participant : null;
    } catch {
      return null;
    }
  }

  private buildInviteLink(inviteCode: string): string {
    const frontendOrigin =
      this.configService.get<string>('app.frontendOrigin') ??
      'http://localhost:3000';
    return `${frontendOrigin.replace(/\/$/, '')}/join/${inviteCode}`;
  }

  private buildMovieCard(movie: Movie): MovieCard {
    return {
      id: movie.id,
      poiskinoId: movie.poiskinoId,
      title: movie.title,
      originalTitle: movie.originalTitle,
      description: movie.description,
      posterUrl: movie.posterUrl,
      rating: movie.rating,
      releaseYear: movie.releaseYear,
      durationMinutes: movie.durationMinutes,
      genres: movie.genres,
    };
  }

  private resolveStatusAfterLeave(
    currentStatus: SessionStatus,
    activeParticipantsCount: number,
  ): SessionStatus {
    if (activeParticipantsCount < 2) {
      return SessionStatus.WAITING;
    }

    return currentStatus;
  }

  private scheduleCloseIfEmpty(sessionId: string): void {
    if (this.closeTimers.has(sessionId)) {
      return;
    }

    const timer = setTimeout(() => {
      this.closeTimers.delete(sessionId);
      void this.closeIfStillEmpty(sessionId);
    }, this.closeDelayMs);

    this.closeTimers.set(sessionId, timer);
  }

  private cancelPendingClose(sessionId: string): void {
    const timer = this.closeTimers.get(sessionId);
    if (!timer) {
      return;
    }

    clearTimeout(timer);
    this.closeTimers.delete(sessionId);
  }

  private async closeIfStillEmpty(sessionId: string): Promise<void> {
    const session = await this.sessionsRepository.findById(sessionId);
    if (!session || session.status === SessionStatus.CLOSED) {
      return;
    }

    const activeParticipantsCount =
      await this.participantsRepository.countActiveBySession(sessionId);
    if (activeParticipantsCount > 0) {
      return;
    }

    await this.sessionsRepository.updateStatus(sessionId, SessionStatus.CLOSED);
    this.emitSessionUpdated(sessionId, SessionStatus.CLOSED);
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

  private buildSelectionPreferencesResponse(preferences: {
    id: string;
    sessionId: string;
    participantId: string;
    genreIds: number[];
    excludedGenreIds: number[];
    minRating: number | null;
    releaseYearFrom: number | null;
    createdAt: Date;
    updatedAt: Date;
  }): SelectionPreferencesResponse {
    return {
      id: preferences.id,
      sessionId: preferences.sessionId,
      participantId: preferences.participantId,
      genreIds: preferences.genreIds,
      excludedGenreIds: preferences.excludedGenreIds,
      minRating: preferences.minRating,
      releaseYearFrom: preferences.releaseYearFrom,
      createdAt: preferences.createdAt.toISOString(),
      updatedAt: preferences.updatedAt.toISOString(),
    };
  }
}
