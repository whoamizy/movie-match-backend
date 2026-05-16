export interface MovieCard {
  id: string;
  poiskinoId: string;
  title: string;
  originalTitle: string | null;
  description: string | null;
  posterUrl: string | null;
  rating: number | null;
  releaseYear: number | null;
  durationMinutes: number | null;
  genres: string[];
}
