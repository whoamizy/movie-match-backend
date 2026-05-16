import { MovieCard } from '../../common/types/movie-card.type';

export const MATCH_CREATED_EVENT = 'match.created';

export class MatchCreatedEvent {
  constructor(
    public readonly sessionId: string,
    public readonly movie: MovieCard,
  ) {}
}
