import { SessionStatus } from '@prisma/client';
import { Socket } from 'socket.io';
import { MoviesService } from '../movies/movies.service';
import { ParticipantsService } from '../participants/participants.service';
import { PreferencesService } from '../preferences/preferences.service';
import { ParticipantContext } from '../common/types/participant-context.type';
import { ParticipantLeftEvent } from '../sessions/events/participant-left.event';
import { SessionsService } from '../sessions/sessions.service';
import { SwipesService } from '../swipes/swipes.service';
import { SessionsGateway } from './sessions.gateway';

type TestSocket = Socket & {
  data: {
    participant?: ParticipantContext;
  };
};

type MockedSocket = TestSocket & {
  disconnect: jest.Mock;
  emit: jest.Mock;
  join: jest.Mock;
  to: jest.Mock;
};

describe('SessionsGateway', () => {
  const participant: ParticipantContext = {
    id: 'participant-1',
    sessionId: 'session-1',
    isCreator: true,
    leftAt: null,
  };
  const sessionState = {
    status: SessionStatus.WAITING,
    participantsCount: 1,
  };

  let participantsService: jest.Mocked<Pick<ParticipantsService, 'validateToken'>>;
  let sessionsService: jest.Mocked<
    Pick<SessionsService, 'getState' | 'getStateBySessionId' | 'leave' | 'rejoin'>
  >;
  let gateway: SessionsGateway;

  beforeEach(() => {
    participantsService = {
      validateToken: jest.fn(),
    };
    sessionsService = {
      getState: jest.fn(),
      getStateBySessionId: jest.fn(),
      leave: jest.fn(),
      rejoin: jest.fn(),
    };
    gateway = new SessionsGateway(
      participantsService as unknown as ParticipantsService,
      sessionsService as unknown as SessionsService,
      {} as PreferencesService,
      {} as MoviesService,
      {} as SwipesService,
    );
    gateway['server'] = {
      to: jest.fn().mockReturnValue({
        emit: jest.fn(),
      }),
    } as any;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('authenticates a socket from the participantToken cookie', async () => {
    participantsService.validateToken.mockResolvedValue(participant);
    sessionsService.rejoin.mockResolvedValue(participant);
    sessionsService.getState.mockResolvedValue(sessionState);
    const roomEmit = jest.fn();
    const client = createSocket({
      cookie: 'theme=dark; participantToken=cookie-token; locale=en',
      roomEmit,
    });

    await gateway.handleConnection(client);

    expect(participantsService.validateToken).toHaveBeenCalledWith(
      'cookie-token',
    );
    expect(sessionsService.rejoin).toHaveBeenCalledWith(participant);
    expect(client.data.participant).toEqual(participant);
    expect(client.join).toHaveBeenCalledWith('session-1');
    expect(client.emit).toHaveBeenCalledWith('session:joined', participant);
    expect(client.emit).toHaveBeenCalledWith('session:state', sessionState);
    expect(client.to).toHaveBeenCalledWith('session-1');
    expect(roomEmit).toHaveBeenCalledWith('participant:joined', {
      participantId: 'participant-1',
      status: SessionStatus.WAITING,
      participantsCount: 1,
    });
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('ignores participant tokens passed through socket auth payloads', async () => {
    const client = createSocket({
      auth: { participantToken: 'auth-token' },
    });

    await gateway.handleConnection(client);

    expect(participantsService.validateToken).not.toHaveBeenCalled();
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('rejoins from the participantToken cookie on session:join', async () => {
    participantsService.validateToken.mockResolvedValue(participant);
    sessionsService.rejoin.mockResolvedValue(participant);
    sessionsService.getState.mockResolvedValue(sessionState);
    const roomEmit = jest.fn();
    const client = createSocket({
      cookie: 'participantToken=cookie-token',
      roomEmit,
    });

    await expect(gateway.join(client)).resolves.toEqual(participant);

    expect(participantsService.validateToken).toHaveBeenCalledWith(
      'cookie-token',
    );
    expect(client.join).toHaveBeenCalledWith('session-1');
    expect(client.emit).toHaveBeenCalledWith('session:state', sessionState);
  });

  it('leaves the session from a socket leave request', async () => {
    sessionsService.leave.mockResolvedValue({
      status: SessionStatus.WAITING,
      participantsCount: 1,
    });
    const client = createSocket();
    client.data.participant = {
      ...participant,
      id: 'participant-2',
      isCreator: false,
    };

    const result = await gateway.leave(client);

    expect(result).toEqual({
      status: SessionStatus.WAITING,
      participantsCount: 1,
    });
    expect(sessionsService.leave).toHaveBeenCalledWith('session-1', {
      ...participant,
      id: 'participant-2',
      isCreator: false,
    });
    expect(client.data.participant?.leftAt).toBeInstanceOf(Date);
  });

  it('broadcasts a participant leave domain event', () => {
    const roomEmit = jest.fn();
    gateway['server'] = {
      to: jest.fn().mockReturnValue({ emit: roomEmit }),
    } as any;

    gateway.handleParticipantLeft(
      new ParticipantLeftEvent(
        'session-1',
        'participant-2',
        SessionStatus.WAITING,
        1,
      ),
    );

    expect(roomEmit).toHaveBeenCalledWith('participant:left', {
      participantId: 'participant-2',
      status: SessionStatus.WAITING,
      participantsCount: 1,
    });
  });

  it('leaves after the last socket stays disconnected past the grace period', async () => {
    jest.useFakeTimers();
    sessionsService.leave.mockResolvedValue({
      status: SessionStatus.WAITING,
      participantsCount: 1,
    });
    participantsService.validateToken.mockResolvedValue(participant);
    sessionsService.rejoin.mockResolvedValue(participant);
    sessionsService.getState.mockResolvedValue(sessionState);
    const firstClient = createSocket({ cookie: 'participantToken=token' });
    const secondClient = createSocket({ cookie: 'participantToken=token' });

    await gateway.handleConnection(firstClient);
    await gateway.handleConnection(secondClient);
    gateway.handleDisconnect(firstClient);

    expect(sessionsService.leave).not.toHaveBeenCalled();
    gateway.handleDisconnect(secondClient);
    await jest.advanceTimersByTimeAsync(4_999);
    expect(sessionsService.leave).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(sessionsService.leave).toHaveBeenCalledWith('session-1', participant);
  });

  it('cancels pending leave when a participant reconnects', async () => {
    jest.useFakeTimers();
    participantsService.validateToken.mockResolvedValue(participant);
    sessionsService.rejoin.mockResolvedValue(participant);
    sessionsService.getState.mockResolvedValue(sessionState);
    const disconnectedClient = createSocket({ cookie: 'participantToken=token' });
    const reconnectedClient = createSocket({ cookie: 'participantToken=token' });

    await gateway.handleConnection(disconnectedClient);
    gateway.handleDisconnect(disconnectedClient);
    await jest.advanceTimersByTimeAsync(2_000);
    await gateway.handleConnection(reconnectedClient);
    await jest.advanceTimersByTimeAsync(5_000);

    expect(sessionsService.leave).not.toHaveBeenCalled();
  });

  it('disconnects sockets without any participant token', async () => {
    const client = createSocket();

    await gateway.handleConnection(client);

    expect(participantsService.validateToken).not.toHaveBeenCalled();
    expect(client.disconnect).toHaveBeenCalledWith(true);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('broadcasts preferences updates and selection readiness', () => {
    const roomEmit = jest.fn();
    const serverTo = jest.fn().mockReturnValue({
      emit: roomEmit,
    });
    gateway['server'] = {
      to: serverTo,
    } as any;

    gateway.handlePreferencesUpdated({
      sessionId: 'session-1',
      participantId: 'participant-1',
    });
    gateway.handleSelectionReady({ sessionId: 'session-1' });

    expect(serverTo).toHaveBeenCalledWith('session-1');
    expect(roomEmit).toHaveBeenCalledWith('preferences:updated', {
      participantId: 'participant-1',
    });
    expect(roomEmit).toHaveBeenCalledWith('selection:ready');
  });

  it('broadcasts the only match as the completed session result', () => {
    const roomEmit = jest.fn();
    gateway['server'] = {
      to: jest.fn().mockReturnValue({ emit: roomEmit }),
    } as any;
    const movie = { id: 'movie-1', title: 'Схватка' } as any;

    gateway.handleMatchCreated({ sessionId: 'session-1', movie });

    expect(roomEmit).toHaveBeenCalledWith('match:created', movie);
    expect(roomEmit).toHaveBeenCalledWith('session:completed');
  });

  function createSocket(options?: {
    auth?: Record<string, string>;
    cookie?: string;
    roomEmit?: jest.Mock;
  }): MockedSocket {
    return {
      data: {},
      handshake: {
        auth: options?.auth ?? {},
        headers: {
          cookie: options?.cookie,
        },
      },
      disconnect: jest.fn(),
      emit: jest.fn(),
      join: jest.fn().mockResolvedValue(undefined),
      to: jest.fn().mockReturnValue({
        emit: options?.roomEmit ?? jest.fn(),
      }),
    } as unknown as MockedSocket;
  }
});
