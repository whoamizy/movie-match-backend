import { Injectable } from '@nestjs/common';
import { Participant } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ParticipantsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    sessionId: string,
    tokenHash: string,
    nickname?: string,
    isCreator = false,
  ): Promise<Participant> {
    return this.prisma.participant.create({
      data: {
        sessionId,
        tokenHash,
        nickname,
        isCreator,
      },
    });
  }

  async countBySession(sessionId: string): Promise<number> {
    return this.prisma.participant.count({ where: { sessionId } });
  }

  async countActiveBySession(sessionId: string): Promise<number> {
    return this.prisma.participant.count({
      where: {
        sessionId,
        leftAt: null,
      },
    });
  }

  async findByTokenHash(tokenHash: string): Promise<Participant | null> {
    return this.prisma.participant.findUnique({ where: { tokenHash } });
  }

  async findById(id: string): Promise<Participant | null> {
    return this.prisma.participant.findUnique({ where: { id } });
  }

  async markLeft(id: string, leftAt = new Date()): Promise<Participant> {
    return this.prisma.participant.update({
      where: { id },
      data: { leftAt },
    });
  }

  async markActive(id: string): Promise<Participant> {
    return this.prisma.participant.update({
      where: { id },
      data: { leftAt: null },
    });
  }
}
