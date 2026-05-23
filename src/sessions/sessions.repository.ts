import { Injectable } from '@nestjs/common';
import { Prisma, Session, SessionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type SessionRecord = Omit<
  Session,
  'movieFeedNextTmdbPage' | 'movieFeedTmdbExhausted'
>;

@Injectable()
export class SessionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(inviteCode: string): Promise<SessionRecord> {
    return this.prisma.session.create({ data: { inviteCode } });
  }

  async findByInviteCode(inviteCode: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({ where: { inviteCode } });
  }

  async findById(id: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({ where: { id } });
  }

  async updateStatus(
    id: string,
    status: SessionStatus,
  ): Promise<SessionRecord> {
    return this.prisma.session.update({
      where: { id },
      data: { status },
    });
  }

  async closeWithCleanup(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const session = await tx.session.update({
        where: { id },
        data: { status: SessionStatus.CLOSED },
      });

      await tx.sessionDeckMovie.deleteMany({ where: { sessionId: id } });
      await tx.participantMovieCursor.deleteMany({ where: { sessionId: id } });

      if (session.finalMovieId === null) {
        await tx.swipe.deleteMany({ where: { sessionId: id } });
        await tx.sessionPreference.deleteMany({ where: { sessionId: id } });
      }
    });
  }

  async withTransaction<T>(
    callback: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(callback);
  }
}
