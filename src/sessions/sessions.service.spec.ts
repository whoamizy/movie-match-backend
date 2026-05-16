import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SessionStatus } from '@prisma/client';
import { ParticipantsRepository } from '../participants/participants.repository';
import { ParticipantsService } from '../participants/participants.service';
import { SessionsRepository } from './sessions.repository';
import { SessionsService } from './sessions.service';

describe('SessionsService', () => {
  let sessionsRepository: jest.Mocked<SessionsRepository>;
  let participantsRepository: jest.Mocked<ParticipantsRepository>;
  let participantsService: jest.Mocked<ParticipantsService>;
  let service: SessionsService;

  beforeEach(() => {
    sessionsRepository = {
      create: jest.fn(),
      findByInviteCode: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
      selectFinalMovie: jest.fn(),
      withTransaction: jest.fn(),
    } as unknown as jest.Mocked<SessionsRepository>;
    participantsRepository = {
      countBySession: jest.fn(),
    } as unknown as jest.Mocked<ParticipantsRepository>;
    participantsService = {
      createAnonymous: jest.fn(),
    } as unknown as jest.Mocked<ParticipantsService>;
    const configService = {
      get: jest.fn().mockReturnValue('http://localhost:3000'),
    } as unknown as ConfigService;
    const eventEmitter = { emit: jest.fn() } as unknown as EventEmitter2;

    service = new SessionsService(
      sessionsRepository,
      participantsRepository,
      participantsService,
      configService,
      eventEmitter,
    );
  });

  it('creates a session with first anonymous participant', async () => {
    sessionsRepository.findByInviteCode.mockResolvedValue(null);
    sessionsRepository.create.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsService.createAnonymous.mockResolvedValue({
      token: 'token',
      participant: {
        id: 'participant-1',
        sessionId: 'session-1',
        tokenHash: 'hash',
        nickname: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    const result = await service.create({});

    expect(result.sessionId).toBe('session-1');
    expect(result.participantToken).toBe('token');
    expect(result.inviteLink).toBe('http://localhost:3000/join/abc');
  });

  it('marks session ready when second participant joins', async () => {
    sessionsRepository.findByInviteCode.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countBySession.mockResolvedValue(1);
    participantsService.createAnonymous.mockResolvedValue({
      token: 'token',
      participant: {
        id: 'participant-2',
        sessionId: 'session-1',
        tokenHash: 'hash',
        nickname: 'Alex',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    sessionsRepository.updateStatus.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.join('abc', { nickname: 'Alex' });

    expect(result.status).toBe(SessionStatus.READY);
    expect(sessionsRepository.updateStatus.mock.calls[0]).toEqual([
      'session-1',
      SessionStatus.READY,
    ]);
  });
});
