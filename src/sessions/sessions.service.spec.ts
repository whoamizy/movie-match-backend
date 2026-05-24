import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { NotFoundException } from '@nestjs/common';
import { SessionStatus } from '@prisma/client';
import { ParticipantsRepository } from '../participants/participants.repository';
import { ParticipantsService } from '../participants/participants.service';
import { SelectionStage } from './dto/selection-state-response.dto';
import {
  PARTICIPANT_LEFT_EVENT,
  ParticipantLeftEvent,
} from './events/participant-left.event';
import { SelectionStateRepository } from './selection-state.repository';
import { SessionsRepository } from './sessions.repository';
import { SessionsService } from './sessions.service';

describe('SessionsService', () => {
  let sessionsRepository: jest.Mocked<SessionsRepository>;
  let participantsRepository: jest.Mocked<ParticipantsRepository>;
  let participantsService: jest.Mocked<ParticipantsService>;
  let selectionStateRepository: jest.Mocked<SelectionStateRepository>;
  let eventEmitter: jest.Mocked<EventEmitter2>;
  let service: SessionsService;

  beforeEach(() => {
    sessionsRepository = {
      create: jest.fn(),
      findByInviteCode: jest.fn(),
      findById: jest.fn(),
      updateStatus: jest.fn(),
      closeWithCleanup: jest.fn(),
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
    selectionStateRepository = {
      findPreferencesByParticipant: jest.fn(),
      countActiveParticipantsWithPreferences: jest.fn(),
      findFinalMovie: jest.fn(),
    } as unknown as jest.Mocked<SelectionStateRepository>;
    const configService = {
      get: jest.fn().mockReturnValue('http://localhost:3000'),
    } as unknown as ConfigService;
    eventEmitter = { emit: jest.fn() } as unknown as jest.Mocked<EventEmitter2>;

    service = new SessionsService(
      sessionsRepository,
      participantsRepository,
      participantsService,
      selectionStateRepository,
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
        isCreator: true,
        leftAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    const result = await service.create();

    expect(result.session.sessionId).toBe('session-1');
    expect(result.session.participantsCount).toBe(1);
    expect(result.participantToken).toBe('token');
    expect(result.session.inviteLink).toBe('http://localhost:3000/join/abc');
    expect(result.session).not.toHaveProperty('participantToken');
    expect(participantsService.createAnonymous.mock.calls[0]).toEqual([
      'session-1',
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

    const result = await service.join('abc');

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
        isCreator: false,
        leftAt: null,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns waiting selection state when participant is alone', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue(
      null,
    );

    const result = await service.getSelectionState('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      stage: SelectionStage.WAITING,
      preferences: null,
      matchedMovie: null,
    });
  });

  it('returns waiting selection state when session is not ready', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.WAITING,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue(
      null,
    );

    const result = await service.getSelectionState('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      stage: SelectionStage.WAITING,
      preferences: null,
      matchedMovie: null,
    });
  });

  it('returns filters selection state when preferences are missing', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue(
      null,
    );

    const result = await service.getSelectionState('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      stage: SelectionStage.FILTERS,
      preferences: null,
      matchedMovie: null,
    });
  });

  it('returns choosing selection state when preferences exist without a final movie', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt,
      updatedAt,
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue({
      id: 'preferences-1',
      sessionId: 'session-1',
      participantId: 'participant-1',
      genreIds: [18],
      excludedGenreIds: [27],
      minRating: 7,
      releaseYearFrom: null,
      createdAt,
      updatedAt,
    });
    selectionStateRepository.countActiveParticipantsWithPreferences.mockResolvedValue(
      2,
    );
    const result = await service.getSelectionState('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      stage: SelectionStage.CHOOSING,
      preferences: {
        id: 'preferences-1',
        sessionId: 'session-1',
        participantId: 'participant-1',
        genreIds: [18],
        excludedGenreIds: [27],
        minRating: 7,
        releaseYearFrom: null,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString(),
      },
      matchedMovie: null,
    });
  });

  it('returns waiting partner filters state when only current participant has preferences', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt,
      updatedAt,
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue({
      id: 'preferences-1',
      sessionId: 'session-1',
      participantId: 'participant-1',
      genreIds: [18],
      excludedGenreIds: [27],
      minRating: 7,
      releaseYearFrom: null,
      createdAt,
      updatedAt,
    });
    selectionStateRepository.countActiveParticipantsWithPreferences.mockResolvedValue(
      1,
    );

    const result = await service.getSelectionState('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      stage: SelectionStage.WAITING_PARTNER_FILTERS,
      preferences: {
        id: 'preferences-1',
        sessionId: 'session-1',
        participantId: 'participant-1',
        genreIds: [18],
        excludedGenreIds: [27],
        minRating: 7,
        releaseYearFrom: null,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString(),
      },
      matchedMovie: null,
    });
  });

  it('returns matched selection state when a completed session has a final movie', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.COMPLETED,
      finalMovieId: 'movie-1',
      createdAt: now,
      updatedAt: now,
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue({
      id: 'preferences-1',
      sessionId: 'session-1',
      participantId: 'participant-1',
      genreIds: [],
      excludedGenreIds: [],
      minRating: null,
      releaseYearFrom: null,
      createdAt: now,
      updatedAt: now,
    });
    selectionStateRepository.findFinalMovie.mockResolvedValue({
      id: 'movie-1',
      poiskinoId: 'pk-1',
      title: 'Схватка',
      originalTitle: 'Heat',
      description: 'A heist movie',
      posterUrl: 'https://example.com/poster.jpg',
      rating: 8.2,
      releaseYear: 1995,
      durationMinutes: 170,
      genreIds: [80],
      genres: ['crime'],
      payload: null,
      createdAt: now,
      updatedAt: now,
    });

    const result = await service.getSelectionState('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      stage: SelectionStage.MATCHED,
      preferences: {
        id: 'preferences-1',
        sessionId: 'session-1',
        participantId: 'participant-1',
        genreIds: [],
        excludedGenreIds: [],
        minRating: null,
        releaseYearFrom: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      matchedMovie: {
        id: 'movie-1',
        poiskinoId: 'pk-1',
        title: 'Схватка',
        originalTitle: 'Heat',
        description: 'A heist movie',
        posterUrl: 'https://example.com/poster.jpg',
        rating: 8.2,
        releaseYear: 1995,
        durationMinutes: 170,
        genres: ['crime'],
      },
    });
    expect(selectionStateRepository.findFinalMovie.mock.calls[0]).toEqual([
      'movie-1',
    ]);
  });

  it('rejects further movie selection after a final movie is found', async () => {
    jest.spyOn(service, 'ensureParticipantInSession').mockResolvedValue();
    jest.spyOn(service, 'getSelectionState').mockResolvedValue({
      stage: SelectionStage.MATCHED,
      preferences: null,
      matchedMovie: null,
    });

    await expect(
      service.ensureSelectionReady('session-1', {
        id: 'participant-1',
        sessionId: 'session-1',
        isCreator: true,
        leftAt: null,
      }),
    ).rejects.toThrow('Movie selection is not active');
  });

  it('rejects completed sessions without a final movie', async () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.COMPLETED,
      finalMovieId: null,
      createdAt: now,
      updatedAt: now,
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue({
      id: 'preferences-1',
      sessionId: 'session-1',
      participantId: 'participant-1',
      genreIds: [],
      excludedGenreIds: [],
      minRating: null,
      releaseYearFrom: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      service.getSelectionState('session-1', {
        id: 'participant-1',
        sessionId: 'session-1',
        isCreator: true,
        leftAt: null,
      }),
    ).rejects.toThrow('Completed session has no final movie');
  });

  it('reports selection ready only after both active participants have preferences', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.READY,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(2);
    selectionStateRepository.countActiveParticipantsWithPreferences.mockResolvedValue(
      1,
    );

    await expect(service.isSelectionReady('session-1')).resolves.toBe(false);

    selectionStateRepository.countActiveParticipantsWithPreferences.mockResolvedValue(
      2,
    );

    await expect(service.isSelectionReady('session-1')).resolves.toBe(true);
  });

  it('returns closed selection state for closed sessions', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.CLOSED,
      finalMovieId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(0);
    selectionStateRepository.findPreferencesByParticipant.mockResolvedValue(
      null,
    );

    const result = await service.getSelectionState('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result).toEqual({
      stage: SelectionStage.CLOSED,
      preferences: null,
      matchedMovie: null,
    });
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
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.markLeft.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      isCreator: true,
      leftAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(0);

    const result = await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result.status).toBe(SessionStatus.WAITING);
    expect(result.participantsCount).toBe(0);

    await jest.advanceTimersByTimeAsync(30_000);

    expect(sessionsRepository.closeWithCleanup.mock.calls[0]).toEqual([
      'session-1',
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
      isCreator: false,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);

    const result = await service.leave('session-1', {
      id: 'participant-2',
      sessionId: 'session-1',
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
    expect(eventEmitter.emit.mock.calls).toContainEqual([
      PARTICIPANT_LEFT_EVENT,
      new ParticipantLeftEvent(
        'session-1',
        'participant-2',
        SessionStatus.WAITING,
        1,
      ),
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
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);

    const result = await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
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

  it('preserves a completed session when a participant leaves', async () => {
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.COMPLETED,
      finalMovieId: 'movie-1',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(1);

    const result = await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result.status).toBe(SessionStatus.COMPLETED);
    expect(result.participantsCount).toBe(1);
    expect(sessionsRepository.updateStatus.mock.calls).toHaveLength(0);
  });

  it('closes a completed session after its last participant leaves', async () => {
    jest.useFakeTimers();
    sessionsRepository.findById.mockResolvedValue({
      id: 'session-1',
      inviteCode: 'abc',
      status: SessionStatus.COMPLETED,
      finalMovieId: 'movie-1',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      isCreator: true,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.countActiveBySession.mockResolvedValue(0);

    const result = await service.leave('session-1', {
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: null,
    });

    expect(result.status).toBe(SessionStatus.COMPLETED);

    await jest.advanceTimersByTimeAsync(30_000);

    expect(sessionsRepository.closeWithCleanup.mock.calls[0]).toEqual([
      'session-1',
    ]);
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

    await expect(service.join('abc')).rejects.toThrow(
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
      isCreator: false,
      leftAt,
    });
    participantsRepository.findById.mockResolvedValue({
      id: 'participant-2',
      sessionId: 'session-1',
      tokenHash: 'hash',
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
      isCreator: false,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.join('abc', 'token');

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
      isCreator: false,
      leftAt: null,
    });
    participantsRepository.countBySession.mockResolvedValue(2);

    await expect(service.join('abc', 'other-token')).rejects.toThrow(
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
      isCreator: true,
      leftAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.markLeft.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      isCreator: true,
      leftAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    participantsRepository.markActive.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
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
      isCreator: true,
      leftAt: null,
    });

    await service.rejoin({
      id: 'participant-1',
      sessionId: 'session-1',
      isCreator: true,
      leftAt: new Date(),
    });

    await jest.advanceTimersByTimeAsync(30_000);

    expect(sessionsRepository.updateStatus.mock.calls).not.toContainEqual([
      'session-1',
      SessionStatus.CLOSED,
    ]);
    expect(sessionsRepository.closeWithCleanup.mock.calls).toHaveLength(0);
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
      isCreator: false,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.rejoin({
      id: 'participant-2',
      sessionId: 'session-1',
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
