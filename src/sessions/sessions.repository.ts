import { Injectable } from '@nestjs/common';
import { Prisma, Session, SessionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SessionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(inviteCode: string): Promise<Session> {
    return this.prisma.session.create({ data: { inviteCode } });
  }

  async findByInviteCode(inviteCode: string): Promise<Session | null> {
    return this.prisma.session.findUnique({ where: { inviteCode } });
  }

  async findById(id: string): Promise<Session | null> {
    return this.prisma.session.findUnique({ where: { id } });
  }

  async updateStatus(id: string, status: SessionStatus): Promise<Session> {
    return this.prisma.session.update({
      where: { id },
      data: { status },
    });
  }

  async selectFinalMovie(id: string, movieId: string): Promise<Session> {
    return this.prisma.session.update({
      where: { id },
      data: {
        status: SessionStatus.COMPLETED,
        finalMovieId: movieId,
      },
    });
  }

  async countMatches(id: string): Promise<number> {
    return this.prisma.match.count({ where: { sessionId: id } });
  }

  async withTransaction<T>(
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(callback);
  }
}
