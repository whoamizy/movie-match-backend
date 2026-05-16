import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { OnEvent } from '@nestjs/event-emitter';
import { Server, Socket } from 'socket.io';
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
import { FinalSelectPayload, JoinSessionPayload } from './dto/realtime-events.dto';

type AuthedSocket = Socket & { data: { participant?: ParticipantContext } };

@WebSocketGateway({
  namespace: '/sessions',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class SessionsGateway implements OnGatewayConnection {
  @WebSocketServer()
  private server: Server;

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
      const participant = await this.participantsService.validateToken(token);
      client.data.participant = participant;
      await client.join(participant.sessionId);
      client.emit('session:joined', participant);
      client.to(participant.sessionId).emit('participant:joined', {
        participantId: participant.id,
      });
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('session:join')
  async join(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: JoinSessionPayload,
  ): Promise<ParticipantContext> {
    const participant = await this.participantsService.validateToken(
      payload.participantToken,
    );
    client.data.participant = participant;
    await client.join(participant.sessionId);
    client.to(participant.sessionId).emit('participant:joined', {
      participantId: participant.id,
    });
    return participant;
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

  @SubscribeMessage('final:select')
  async selectFinal(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() payload: FinalSelectPayload,
  ): Promise<{ selected: true }> {
    const participant = this.getParticipant(client);
    await this.sessionsService.selectFinalMovie(
      participant.sessionId,
      participant.sessionId,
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

  @OnEvent(SESSION_UPDATED_EVENT)
  handleSessionUpdated(event: SessionUpdatedEvent): void {
    this.server.to(event.sessionId).emit('session:updated', {
      status: event.status,
    });

    if (event.status === 'READY') {
      this.server.to(event.sessionId).emit('session:ready');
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

    const header = client.handshake.headers['x-participant-token'];
    return Array.isArray(header) ? header[0] : header;
  }
}
