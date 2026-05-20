import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { OnEvent } from '@nestjs/event-emitter';
import { SessionStatus } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { extractParticipantTokenFromHeaders } from '../common/auth/participant-token.extractor';
import { ParticipantContext } from '../common/types/participant-context.type';
import {
  MATCH_CREATED_EVENT,
  MatchCreatedEvent,
} from '../matches/events/match-created.event';
import { MoviesService } from '../movies/movies.service';
import { ParticipantsService } from '../participants/participants.service';
import { PreferencesService } from '../preferences/preferences.service';
import { UpdatePreferencesDto } from '../preferences/dto/update-preferences.dto';
import {
  PREFERENCES_UPDATED_EVENT,
  PreferencesUpdatedEvent,
} from '../preferences/events/preferences-updated.event';
import {
  SELECTION_READY_EVENT,
  SelectionReadyEvent,
} from '../preferences/events/selection-ready.event';
import {
  FINAL_SELECTED_EVENT,
  FinalSelectedEvent,
} from '../sessions/events/final-selected.event';
import {
  SESSION_UPDATED_EVENT,
  SessionUpdatedEvent,
} from '../sessions/events/session-updated.event';
import { SessionsService } from '../sessions/sessions.service';
import { CreateSwipeDto } from '../swipes/dto/create-swipe.dto';
import {
  SWIPE_CREATED_EVENT,
  SwipeCreatedEvent,
} from '../swipes/events/swipe-created.event';
import { SwipesService } from '../swipes/swipes.service';
import {
  FinalSelectPayload,
  JoinSessionPayload,
  ParticipantJoinedPayload,
  ParticipantLeftPayload,
  PreferencesUpdatedPayload,
  SessionReadyPayload,
  SessionStatePayload,
  SessionUpdatedPayload,
} from './dto/realtime-events.dto';

type AuthedSocket = Socket & {
  data: { participant?: ParticipantContext; presenceRegistered?: boolean };
};

@WebSocketGateway({
  namespace: '/sessions',
})
export class SessionsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  private server: Server;

  private readonly participantSocketCounts = new Map<string, number>();

  constructor(
    private readonly participantsService: ParticipantsService,
    private readonly sessionsService: SessionsService,
    private readonly preferencesService: PreferencesService,
    private readonly moviesService: MoviesService,
    private readonly swipesService: SwipesService,
  ) {}

  async handleConnection(client: AuthedSocket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const tokenParticipant = await this.participantsService.validateToken(token);
      const participant = await this.sessionsService.rejoin(tokenParticipant);
      client.data.participant = participant;
      this.registerParticipantSocket(client, participant);
      await client.join(participant.sessionId);
      client.emit('session:joined', participant);
      const state: SessionStatePayload =
        await this.sessionsService.getState(participant);
      client.emit('session:state', state);
      client.to(participant.sessionId).emit('participant:joined', {
        participantId: participant.id,
        status: state.status,
        participantsCount: state.participantsCount,
      } satisfies ParticipantJoinedPayload);
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('session:join')
  async join(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: JoinSessionPayload,
  ): Promise<ParticipantContext> {
    const tokenParticipant = await this.participantsService.validateToken(
      payload.participantToken,
    );
    const participant = await this.sessionsService.rejoin(tokenParticipant);
    client.data.participant = participant;
    this.registerParticipantSocket(client, participant);
    await client.join(participant.sessionId);
    const state: SessionStatePayload =
      await this.sessionsService.getState(participant);
    client.emit('session:state', state);
    client.to(participant.sessionId).emit('participant:joined', {
      participantId: participant.id,
      status: state.status,
      participantsCount: state.participantsCount,
    } satisfies ParticipantJoinedPayload);
    return participant;
  }

  async handleDisconnect(client: AuthedSocket): Promise<void> {
    const participant = client.data.participant as ParticipantContext | undefined;
    if (!participant || participant.leftAt) {
      return;
    }

    if (!this.unregisterParticipantSocket(client, participant)) {
      return;
    }

    const result = await this.sessionsService.leave(
      participant.sessionId,
      participant,
    );
    this.server.to(participant.sessionId).emit('participant:left', {
      participantId: participant.id,
      status: result.status,
      participantsCount: result.participantsCount,
    } satisfies ParticipantLeftPayload);
    client.data.participant = {
      ...participant,
      leftAt: new Date(),
    };
  }

  @SubscribeMessage('preferences:update')
  async updatePreferences(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: UpdatePreferencesDto,
  ) {
    const participant = this.getParticipant(client);
    return this.preferencesService.update(
      participant.sessionId,
      participant,
      payload,
    );
  }

  @SubscribeMessage('swipe:create')
  async createSwipe(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: CreateSwipeDto,
  ) {
    const participant = this.getParticipant(client);
    return this.swipesService.create(participant.sessionId, participant, payload);
  }

  @SubscribeMessage('movie:next')
  async nextMovie(@ConnectedSocket() client: AuthedSocket) {
    const participant = this.getParticipant(client);
    return this.moviesService.getNextMovie(participant.sessionId, participant);
  }

  @SubscribeMessage('session:leave')
  async leave(
    @ConnectedSocket() client: AuthedSocket,
  ): Promise<{ status: SessionStatus; participantsCount: number }> {
    const participant = this.getParticipant(client);
    const result = await this.sessionsService.leave(
      participant.sessionId,
      participant,
    );
    this.clearParticipantSockets(client, participant);
    client.to(participant.sessionId).emit('participant:left', {
      participantId: participant.id,
      status: result.status,
      participantsCount: result.participantsCount,
    } satisfies ParticipantLeftPayload);
    client.data.participant = {
      ...participant,
      leftAt: new Date(),
    };
    return result;
  }

  @SubscribeMessage('final:select')
  async selectFinal(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: FinalSelectPayload,
  ): Promise<{ selected: true }> {
    const participant = this.getParticipant(client);
    await this.sessionsService.selectFinalMovie(
      participant.sessionId,
      participant,
      payload.movieId,
    );
    return { selected: true };
  }

  @OnEvent(MATCH_CREATED_EVENT)
  handleMatchCreated(event: MatchCreatedEvent): void {
    this.server.to(event.sessionId).emit('match:created', event.movie);
  }

  @OnEvent(SWIPE_CREATED_EVENT)
  handleSwipeCreated(event: SwipeCreatedEvent): void {
    this.server.to(event.sessionId).emit('swipe:created', {
      participantId: event.participantId,
      movieId: event.movieId,
      decision: event.decision,
    });
  }

  @OnEvent(PREFERENCES_UPDATED_EVENT)
  handlePreferencesUpdated(event: PreferencesUpdatedEvent): void {
    this.server.to(event.sessionId).emit('preferences:updated', {
      participantId: event.participantId,
    } satisfies PreferencesUpdatedPayload);
  }

  @OnEvent(SELECTION_READY_EVENT)
  handleSelectionReady(event: SelectionReadyEvent): void {
    this.server.to(event.sessionId).emit('selection:ready');
  }

  @OnEvent(SESSION_UPDATED_EVENT)
  async handleSessionUpdated(event: SessionUpdatedEvent): Promise<void> {
    const state = await this.sessionsService.getStateBySessionId(
      event.sessionId,
    );

    this.server.to(event.sessionId).emit('session:updated', {
      status: state.status,
      participantsCount: state.participantsCount,
    } satisfies SessionUpdatedPayload);

    if (event.status === SessionStatus.READY) {
      this.server.to(event.sessionId).emit('session:ready', {
        status: state.status,
        participantsCount: state.participantsCount,
      } satisfies SessionReadyPayload);
    }

    if (event.status === SessionStatus.CLOSED) {
      this.server.to(event.sessionId).emit('session:closed');
    }
  }

  @OnEvent(FINAL_SELECTED_EVENT)
  handleFinalSelected(event: FinalSelectedEvent): void {
    this.server.to(event.sessionId).emit('final:selected', {
      movieId: event.movieId,
    });
    this.server.to(event.sessionId).emit('session:completed');
  }

  private getParticipant(client: AuthedSocket): ParticipantContext {
    const participant = client.data.participant as ParticipantContext | undefined;
    if (!participant) {
      throw new Error('Socket is not authenticated');
    }

    return participant;
  }

  private extractToken(client: Socket): string | undefined {
    const authToken = client.handshake.auth?.participantToken;
    if (typeof authToken === 'string') {
      return authToken;
    }

    return extractParticipantTokenFromHeaders(client.handshake.headers);
  }

  private registerParticipantSocket(
    client: AuthedSocket,
    participant: ParticipantContext,
  ): void {
    if (client.data.presenceRegistered) {
      return;
    }

    const socketsCount = this.participantSocketCounts.get(participant.id) ?? 0;
    this.participantSocketCounts.set(participant.id, socketsCount + 1);
    client.data.presenceRegistered = true;
  }

  private unregisterParticipantSocket(
    client: AuthedSocket,
    participant: ParticipantContext,
  ): boolean {
    if (!client.data.presenceRegistered) {
      return true;
    }

    const socketsCount = this.participantSocketCounts.get(participant.id) ?? 0;
    if (socketsCount <= 0) {
      client.data.presenceRegistered = false;
      return false;
    }

    if (socketsCount > 1) {
      this.participantSocketCounts.set(participant.id, socketsCount - 1);
      client.data.presenceRegistered = false;
      return false;
    }

    this.participantSocketCounts.delete(participant.id);
    client.data.presenceRegistered = false;
    return true;
  }

  private clearParticipantSockets(
    client: AuthedSocket,
    participant: ParticipantContext,
  ): void {
    this.participantSocketCounts.delete(participant.id);
    client.data.presenceRegistered = false;
  }
}
