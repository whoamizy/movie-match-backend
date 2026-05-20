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
