import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Movie } from '@prisma/client';
import { MovieCard } from '../common/types/movie-card.type';
import { ParticipantContext } from '../common/types/participant-context.type';
import { hasRussianTitle } from '../movies/movie-title.util';
import { MoviesService } from '../movies/movies.service';
import { SessionsService } from '../sessions/sessions.service';
import {
  MATCH_CREATED_EVENT,
  MatchCreatedEvent,
} from './events/match-created.event';
import { MatchesRepository } from './matches.repository';

@Injectable()
export class MatchesService {
  constructor(
    private readonly matchesRepository: MatchesRepository,
    private readonly moviesService: MoviesService,
    private readonly sessionsService: SessionsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createIfBothLiked(
    sessionId: string,
    movie: Movie,
  ): Promise<MovieCard | null> {
    if (!hasRussianTitle(movie.title)) {
      return null;
    }

    const likesCount = await this.matchesRepository.countLikes(sessionId, movie.id);

    if (likesCount < 2) {
      return null;
    }

    await this.matchesRepository.create(sessionId, movie.id);
    const card = this.moviesService.toCard(movie);
    this.eventEmitter.emit(
      MATCH_CREATED_EVENT,
      new MatchCreatedEvent(sessionId, card),
    );

    return card;
  }

  async list(
    sessionId: string,
    participant: ParticipantContext,
  ): Promise<MovieCard[]> {
    await this.sessionsService.ensureParticipantInSession(
      sessionId,
      participant,
    );
    const matches = await this.matchesRepository.findBySession(sessionId);

    return matches
      .map((match) => match.movie as Movie)
      .filter((movie) => hasRussianTitle(movie.title))
      .map((movie) => this.moviesService.toCard(movie));
  }
}
