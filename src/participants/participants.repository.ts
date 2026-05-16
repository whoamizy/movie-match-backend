import { Injectable } from '@nestjs/common';
import { Participant } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ParticipantsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(sessionId: string, tokenHash: string, nickname?: string): Promise<Participant> {
    return this.prisma.participant.create({
      data: {
        sessionId,
        tokenHash,
        nickname,
      },
    });
  }

  async countBySession(sessionId: string): Promise<number> {
    return this.prisma.participant.count({ where: { sessionId } });
  }

  async findByTokenHash(tokenHash: string): Promise<Participant | null> {
    return this.prisma.participant.findUnique({ where: { tokenHash } });
  }

  async findById(id: string): Promise<Participant | null> {
    return this.prisma.participant.findUnique({ where: { id } });
  }
}
