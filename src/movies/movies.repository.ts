import { Injectable } from '@nestjs/common';
import { Movie, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MovieSearchCriteria } from './types/movie-search-criteria.type';

@Injectable()
export class MoviesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findNextForParticipant(
    sessionId: string,
    participantId: string,
    criteria: MovieSearchCriteria,
  ): Promise<Movie | null> {
    return this.prisma.movie.findFirst({
      where: {
        swipes: {
          none: {
            sessionId,
            participantId,
          },
        },
        ...(criteria.genres.length > 0
          ? { genres: { hasSome: criteria.genres } }
          : {}),
        ...(criteria.minRating !== undefined
          ? { rating: { gte: criteria.minRating } }
          : {}),
        ...(criteria.releaseYearFrom !== undefined ||
        criteria.releaseYearTo !== undefined
          ? {
              releaseYear: {
                gte: criteria.releaseYearFrom,
                lte: criteria.releaseYearTo,
              },
            }
          : {}),
        ...(criteria.maxDurationMinutes !== undefined
          ? { durationMinutes: { lte: criteria.maxDurationMinutes } }
          : {}),
      },
      orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async upsertFromExternal(data: {
    poiskinoId: string;
    title: string;
    originalTitle?: string | null;
    description?: string | null;
    posterUrl?: string | null;
    rating?: number | null;
    releaseYear?: number | null;
    durationMinutes?: number | null;
    genres: string[];
    payload?: Prisma.InputJsonValue;
  }): Promise<Movie> {
    return this.prisma.movie.upsert({
      where: { poiskinoId: data.poiskinoId },
      update: data,
      create: data,
    });
  }

  async findById(id: string): Promise<Movie | null> {
    return this.prisma.movie.findUnique({ where: { id } });
  }
}
