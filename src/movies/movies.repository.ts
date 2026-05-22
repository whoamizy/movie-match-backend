import { Injectable } from '@nestjs/common';
import { Movie, ParticipantMovieCursor, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { hasRussianTitle } from './movie-title.util';

export interface RankedDeckMovie {
  movieId: string;
  rank: number;
  score: number;
}

@Injectable()
export class MoviesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countDeckMovies(sessionId: string): Promise<number> {
    return this.prisma.sessionDeckMovie.count({
      where: { sessionId },
    });
  }

  async createDeckMovies(
    sessionId: string,
    movies: RankedDeckMovie[],
  ): Promise<void> {
    if (movies.length === 0) {
      return;
    }

    await this.prisma.sessionDeckMovie.createMany({
      data: movies.map((movie) => ({
        sessionId,
        movieId: movie.movieId,
        rank: movie.rank,
        score: movie.score,
      })),
      skipDuplicates: true,
    });
  }

  async findCandidatePool(limit: number): Promise<Movie[]> {
    const movies = await this.prisma.movie.findMany({
      take: limit,
      orderBy: [{ rating: 'desc' }, { createdAt: 'desc' }],
    });

    return movies.filter((movie) => hasRussianTitle(movie.title));
  }

  async findNextDeckMovieForParticipant(
    sessionId: string,
    participantId: string,
  ): Promise<Movie | null> {
    const deckMovies = await this.prisma.sessionDeckMovie.findMany({
      where: {
        sessionId,
        movie: {
          swipes: {
            none: {
              sessionId,
              participantId,
            },
          },
        },
      },
      include: {
        movie: true,
      },
      orderBy: { rank: 'asc' },
      take: 1000,
    });

    return (
      deckMovies.find((deckMovie) => hasRussianTitle(deckMovie.movie.title))
        ?.movie ?? null
    );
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
