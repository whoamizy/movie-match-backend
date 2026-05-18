import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes, createHash } from 'node:crypto';
import { Participant } from '@prisma/client';
import { ParticipantContext } from '../common/types/participant-context.type';
import { ParticipantsRepository } from './participants.repository';

export interface CreatedParticipant {
  participant: Participant;
  token: string;
}

@Injectable()
export class ParticipantsService {
  constructor(private readonly participantsRepository: ParticipantsRepository) {}

  async createAnonymous(
    sessionId: string,
    nickname?: string,
    isCreator = false,
  ): Promise<CreatedParticipant> {
    const token = this.generateToken();
    const tokenHash = this.hashToken(token);
    const participant = await this.participantsRepository.create(
      sessionId,
      tokenHash,
      nickname,
      isCreator,
    );

    return { participant, token };
  }

  async validateToken(token: string): Promise<ParticipantContext> {
    const participant = await this.participantsRepository.findByTokenHash(
      this.hashToken(token),
    );

    if (!participant) {
      throw new UnauthorizedException('Invalid participant token');
    }

    return {
      id: participant.id,
      sessionId: participant.sessionId,
      nickname: participant.nickname,
      isCreator: participant.isCreator,
      leftAt: participant.leftAt,
    };
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private generateToken(): string {
    return randomBytes(32).toString('base64url');
  }
}
