import { UnauthorizedException } from '@nestjs/common';
import { ParticipantsRepository } from './participants.repository';
import { ParticipantsService } from './participants.service';

describe('ParticipantsService', () => {
  let repository: jest.Mocked<ParticipantsRepository>;
  let service: ParticipantsService;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      countBySession: jest.fn(),
      findByTokenHash: jest.fn(),
      findById: jest.fn(),
    } as unknown as jest.Mocked<ParticipantsRepository>;
    service = new ParticipantsService(repository);
  });

  it('creates anonymous participant and returns raw token once', async () => {
    repository.create.mockResolvedValue({
      id: 'participant-1',
      sessionId: 'session-1',
      tokenHash: 'hash',
      nickname: 'Sam',
      isCreator: false,
      leftAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await service.createAnonymous('session-1', 'Sam');

    expect(result.token).toHaveLength(43);
    expect(repository.create.mock.calls[0]).toEqual([
      'session-1',
      expect.any(String),
      'Sam',
      false,
    ]);
    expect(result.participant.id).toBe('participant-1');
  });

  it('rejects invalid participant token', async () => {
    repository.findByTokenHash.mockResolvedValue(null);

    await expect(service.validateToken('missing')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
