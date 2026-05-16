import { IsEnum, IsUUID } from 'class-validator';

export enum SwipeDecisionDto {
  LIKE = 'like',
  DISLIKE = 'dislike',
}

export class CreateSwipeDto {
  @IsUUID()
  movieId: string;

  @IsEnum(SwipeDecisionDto)
  decision: SwipeDecisionDto;
}
