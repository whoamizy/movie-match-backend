import { ConflictException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma, SwipeDecision } from '@prisma/client';
import { MovieCard } from '../common/types/movie-card.type';
import { ParticipantContext } from '../common/types/participant-context.type';
import { MatchesService } from '../matches/matches.service';
import { MoviesService } from '../movies/movies.service';
import { SessionsService } from '../sessions/sessions.service';
import { CreateSwipeDto, SwipeDecisionDto } from './dto/create-swipe.dto';
import {
  SWIPE_CREATED_EVENT,
  SwipeCreatedEvent,
} from './events/swipe-created.event';
import { SwipesRepository } from './swipes.repository';

export interface SwipeResponse {
  matchedMovie: MovieCard | null;
  swipeId: string;
}

@Injectable()
export class SwipesService {
  constructor(
    private readonly swipesRepository: SwipesRepository,
    private readonly sessionsService: SessionsService,
    private readonly moviesService: MoviesService,
    private readonly matchesService: MatchesService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async create(
    sessionId: string,
    participant: ParticipantContext,
    dto: CreateSwipeDto,
  ): Promise<SwipeResponse> {
    await this.sessionsService.ensureSelectionReady(sessionId, participant);
    const movie = await this.moviesService.ensureMovieExists(dto.movieId);
    const decision = this.toPrismaDecision(dto.decision);

    try {
      const swipe = await this.swipesRepository.create({
        sessionId,
        participantId: participant.id,
        movieId: dto.movieId,
        decision,
      });

      this.eventEmitter.emit(
        SWIPE_CREATED_EVENT,
        new SwipeCreatedEvent(sessionId, participant.id, dto.movieId, decision),
      );
      await this.moviesService.clearCurrentMovie(sessionId, participant.id);

      let matchedMovie: MovieCard | null = null;
      if (decision === SwipeDecision.LIKE) {
        matchedMovie = await this.matchesService.createIfBothLiked(
          sessionId,
          movie,
        );
      }

      return {
        matchedMovie,
        swipeId: swipe.id,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Movie already swiped by participant');
      }

      throw error;
    }
  }

  private toPrismaDecision(decision: SwipeDecisionDto): SwipeDecision {
    return decision === SwipeDecisionDto.LIKE
      ? SwipeDecision.LIKE
      : SwipeDecision.DISLIKE;
  }
}
