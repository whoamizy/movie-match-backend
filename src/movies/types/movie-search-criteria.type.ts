export interface MovieSearchCriteria {
  genreIds: number[];
  minRating?: number;
  releaseYearFrom?: number;
  releaseYearTo?: number;
}
