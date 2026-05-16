export interface MovieSearchCriteria {
  genres: string[];
  minRating?: number;
  releaseYearFrom?: number;
  releaseYearTo?: number;
  maxDurationMinutes?: number;
}
