import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { NotFoundException } from '@nestjs/common';
import { SessionStatus } from '@prisma/client';
import { ParticipantsRepository } from '../participants/participants.repository';
import { ParticipantsService } from '../participants/participants.service';
import { SessionsRepository } from './sessions.repository';
import { SessionsService } from './sessions.service';

describe('SessionsService', () => {
  let sessionsRepository: jest.Mocked<SessionsRepository>;
  let participantsRepository: jest.Mocked<ParticipantsRepository>;
  let participantsService: jest.Mocked<ParticipantsService>;
  let eventEmitter: jest.Mocked<EventEmitter2>;
  let service: SessionsService;

  beforeEach(() => {
    sessionsRepository = {
      create: jest.fn(),
      findByInviteCode: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
      selectFinalMovie: jest.fn(),
      countMatches: jest.fn(),
      withTransaction: jest.fn(),
    } as unknown as jest.Mocked<SessionsRepository>;
    participantsRepository = {
      countBySession: jest.fn(),
      countActiveBySession: jest.fn(),
      findById: jest.fn(),
      markLeft: jest.fn(),
      markActive: jest.fn(),
    } as unknown as jest.Mocked<ParticipantsRepository>;
    participantsService = {
      createAnonymous: jest.fn(),
      validateToken: jest.fn(),
    } as unknown as jest.Mocked<ParticipantsService>;
    const configService = {
      get: jest.fn().mockReturnValue('http://localhost:3000'),
    } as unknown as ConfigService;
    eventEmitter = { emit: jest.fn() } as unknown as jest.Mocked<EventEmitter2>;

    service = new SessionsService(
      sessionsRepository,
      participantsRepository,
      participantsService,
      configService,
      eventEmitter,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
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
        isCreator: true,
        leftAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    const result = await service.create({});

    expect(result.session.sessionId).toBe('session-1');
    expect(result.session.participantsCount).toBe(1);
    expect(result.participantToken).toBe('token');
    expect(result.session.inviteLink).toBe('http://localhost:3000/join/abc');
    expect(result.session).not.toHaveProperty('participantToken');
    expect(participantsService.createAnonymous.mock.calls[0]).toEqual([
      'session-1',
      undefined,
      true,
    ]);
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
        isCreator: false,
        leftAt: null,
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

    expect(result.session.status).toBe(SessionStatus.READY);
    expect(result.session.participantsCount).toBe(2);
    expect(result.session).not.toHaveProperty('participantToken');
    expect(sessionsRepository.updateStatus.mock.calls[0]).toEqual([
      'session-1',
      SessionStatus.READY,
    ]);
  });

  it('returns current session for a valid participant context', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);

    const result = await service.getCurrent({
      id: 'participant-1',
      sessionId: 'session-1',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      sessionId: 'session-1',
      inviteCode: 'abc',
      inviteLink: 'http://localhost:3000/join/abc',
      participantsCount: 2,
      status: SessionStatus.READY,
      participant: {
        id: 'participant-1',
        nickname: 'Sam',
        isCreator: true,
      },
    });
  });

  it('throws when current participant session is missing', async () => {
    sessionsRepository.findById.mockResolvedValue(null);

    await expect(
      service.getCurrent({
        id: 'participant-1',
        sessionId: 'missing-session',
        nickname: null,
        isCreator: false,
        leftAt: null,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('keeps a waiting session open and schedules close when the last active participant leaves', async () => {
    jest.useFakeTimers();
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.markLeft.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: true,
      leftAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(0);

    const result = await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
    });

    expect(result.status).toBe(SessionStatus.WAITING);
    expect(result.participantsCount).toBe(0);

    await jest.advanceTimersByTimeAsync(30_000);

    expect(sessionsRepository.updateStatus.mock.calls[0]).toEqual([
      'session-1',
      SessionStatus.CLOSED,
    ]);
  });

  it('returns a ready session to waiting when one non-creator leaves', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-2',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Alex',
      isCreator: false,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);

    const result = await service.leave('session-1', {
      id: 'participant-2',
      sessionId: 'session-1',
      nickname: 'Alex',
      isCreator: false,
      leftAt: null,
    });

    expect(result.status).toBe(SessionStatus.WAITING);
    expect(result.participantsCount).toBe(1);
    expect(participantsRepository.markLeft.mock.calls[0]).toEqual([
      'participant-2',
    ]);
    expect(sessionsRepository.updateStatus.mock.calls[0]).toEqual([
      'session-1',
      SessionStatus.WAITING,
    ]);
  });

  it('returns a ready session to waiting when the creator leaves one active participant', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);

    const result = await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
    });

    expect(result.status).toBe(SessionStatus.WAITING);
    expect(result.participantsCount).toBe(1);
    expect(participantsRepository.markLeft.mock.calls[0]).toEqual([
      'participant-1',
    ]);
    expect(sessionsRepository.updateStatus.mock.calls[0]).toEqual([
      'session-1',
      SessionStatus.WAITING,
    ]);
  });

  it('does not count matches when resolving leave status', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);

    const result = await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
    });

    expect(result.status).toBe(SessionStatus.WAITING);
    expect(result.participantsCount).toBe(1);
    expect(sessionsRepository.countMatches.mock.calls).toHaveLength(0);
  });

  it('rejects a replacement participant after two participants have existed', async () => {
    sessionsRepository.findByInviteCode.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countBySession.mockResolvedValue(2);

    await expect(service.join('abc', { nickname: 'New' })).rejects.toThrow(
      'Session already has two participants',
    );
    expect(participantsService.createAnonymous.mock.calls).toHaveLength(0);
  });

  it('rejoins an existing participant from invite when their cookie matches the session', async () => {
    const leftAt = new Date();
    sessionsRepository.findByInviteCode.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    sessionsRepository.findById
      .mockResolvedValueOnce({
        id: 'session-1',
        inviteCode: 'abc',
        status: SessionStatus.WAITING,
        finalMovieId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .mockResolvedValueOnce({
        id: 'session-1',
        inviteCode: 'abc',
        status: SessionStatus.READY,
        finalMovieId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    participantsService.validateToken.mockResolvedValue({
      id: 'participant-2',
      sessionId: 'session-1',
      nickname: 'Alex',
      isCreator: false,
      leftAt,
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-2',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Alex',
      isCreator: false,
      leftAt,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);
    participantsRepository.markActive.mockResolvedValue({
      id: 'participant-2',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Alex',
      isCreator: false,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.join('abc', { nickname: 'Ignored' }, 'token');

    expect(result.participantToken).toBeUndefined();
    expect(result.session.status).toBe(SessionStatus.READY);
    expect(result.session.participantsCount).toBe(2);
    expect(result.session.participant.id).toBe('participant-2');
    expect(participantsService.createAnonymous.mock.calls).toHaveLength(0);
    expect(participantsRepository.markActive.mock.calls[0]).toEqual([
      'participant-2',
    ]);
  });

  it('does not use a cookie from another session as an invite rejoin', async () => {
    sessionsRepository.findByInviteCode.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsService.validateToken.mockResolvedValue({
      id: 'participant-other',
      sessionId: 'session-other',
      nickname: null,
      isCreator: false,
      leftAt: null,
    });
    participantsRepository.countBySession.mockResolvedValue(2);

    await expect(service.join('abc', {}, 'other-token')).rejects.toThrow(
      'Session already has two participants',
    );
    expect(participantsService.createAnonymous.mock.calls).toHaveLength(0);
  });

  it('cancels pending close when an old participant rejoins', async () => {
    jest.useFakeTimers();
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: true,
      leftAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.markLeft.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: true,
      leftAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.markActive.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);

    await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      nickname: 'Sam',
      isCreator: true,
      leftAt: null,
    });

    await service.rejoin({
      id: 'participant-1',
      sessionId: 'session-1',
      nickname: 'Sam',
      isCreator: true,
      leftAt: new Date(),
    });

    await jest.advanceTimersByTimeAsync(30_000);

    expect(sessionsRepository.updateStatus.mock.calls).not.toContainEqual([
      'session-1',
      SessionStatus.CLOSED,
    ]);
  });

  it('reactivates an old participant and marks the session ready', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-2',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Alex',
      isCreator: false,
      leftAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);
    participantsRepository.markActive.mockResolvedValue({
      id: 'participant-2',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Alex',
      isCreator: false,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.rejoin({
      id: 'participant-2',
      sessionId: 'session-1',
      nickname: 'Alex',
      isCreator: false,
      leftAt: new Date(),
    });

    expect(result.leftAt).toBeNull();
    expect(participantsRepository.markActive.mock.calls[0]).toEqual([
      'participant-2',
    ]);
    expect(sessionsRepository.updateStatus.mock.calls[0]).toEqual([
      'session-1',
      SessionStatus.READY,
    ]);
  });
});
