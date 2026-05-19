export enum SelectionStage {
  WAITING = 'WAITING',
  FILTERS = 'FILTERS',
  CHOOSING = 'CHOOSING',
  MATCHED = 'MATCHED',
  FINISHED = 'FINISHED',
}

export interface SelectionPreferencesResponse {
  id: string;
  sessionId: string;
  participantId: string;
  genres: string[];
  minRating: number | null;
  releaseYearFrom: number | null;
  releaseYearTo: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface SelectionStateResponse {
  stage: SelectionStage;
  preferences: SelectionPreferencesResponse | null;
}
