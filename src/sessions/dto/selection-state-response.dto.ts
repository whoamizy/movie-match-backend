import { MovieCard } from '../../common/types/movie-card.type';

export enum SelectionStage {
  WAITING = 'WAITING',
  FILTERS = 'FILTERS',
  WAITING_PARTNER_FILTERS = 'WAITING_PARTNER_FILTERS',
  CHOOSING = 'CHOOSING',
  MATCHED = 'MATCHED',
  FINISHED = 'FINISHED',
}

export interface SelectionPreferencesResponse {
  id: string;
  sessionId: string;
  participantId: string;
  genreIds: number[];
  excludedGenreIds: number[];
  minRating: number | null;
  releaseYearFrom: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SelectionStateResponse {
  stage: SelectionStage;
  preferences: SelectionPreferencesResponse | null;
  matchedMovie: MovieCard | null;
}
