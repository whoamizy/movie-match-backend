import { Injectable } from '@nestjs/common';
import { Movie, ParticipantMovieCursor, Prisma } from '@prisma/client';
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
        ...(criteria.genreIds.length > 0
          ? { genreIds: { hasSome: criteria.genreIds } }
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
    genreIds: number[];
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

  async findCurrentCursor(
    sessionId: string,
    participantId: string,
  ): Promise<(ParticipantMovieCursor & { currentMovie: Movie | null }) | null> {
    return this.prisma.participantMovieCursor.findFirst({
      where: {
        sessionId,
        participantId,
      },
      include: {
        currentMovie: true,
      },
    });
  }

  async hasParticipantSwipedMovie(
    sessionId: string,
    participantId: string,
    movieId: string,
  ): Promise<boolean> {
    const swipe = await this.prisma.swipe.findUnique({
      where: {
        sessionId_participantId_movieId: {
          sessionId,
          participantId,
          movieId,
        },
      },
      select: {
        id: true,
      },
    });

    return Boolean(swipe);
  }

  async assignCurrentMovie(data: {
    sessionId: string;
    participantId: string;
    movieId: string;
    tmdbPage: number;
  }): Promise<void> {
    await this.prisma.participantMovieCursor.upsert({
      where: {
        participantId: data.participantId,
      },
      update: {
        sessionId: data.sessionId,
        currentMovieId: data.movieId,
        tmdbPage: data.tmdbPage,
      },
      create: {
        sessionId: data.sessionId,
        participantId: data.participantId,
        currentMovieId: data.movieId,
        tmdbPage: data.tmdbPage,
      },
    });
  }

  async advanceCursor(data: {
    sessionId: string;
    participantId: string;
    tmdbPage: number;
  }): Promise<void> {
    await this.prisma.participantMovieCursor.upsert({
      where: {
        participantId: data.participantId,
      },
      update: {
        sessionId: data.sessionId,
        currentMovieId: null,
        tmdbPage: data.tmdbPage,
      },
      create: {
        sessionId: data.sessionId,
        participantId: data.participantId,
        currentMovieId: null,
        tmdbPage: data.tmdbPage,
      },
    });
  }

  async clearCurrentMovie(
    sessionId: string,
    participantId: string,
  ): Promise<void> {
    await this.prisma.participantMovieCursor.updateMany({
      where: {
        sessionId,
        participantId,
      },
      data: {
        currentMovieId: null,
      },
    });
  }
}
