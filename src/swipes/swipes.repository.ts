import { Injectable } from '@nestjs/common';
import { Swipe, SwipeDecision } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SwipesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: {
    sessionId: string;
    participantId: string;
    movieId: string;
    decision: SwipeDecision;
  }): Promise<Swipe> {
    return this.prisma.swipe.create({ data });
  }
}
