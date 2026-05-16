import { IsEnum, IsString, IsUUID } from 'class-validator';
import { SwipeDecisionDto } from '../../swipes/dto/create-swipe.dto';

export class JoinSessionPayload {
  @IsString()
  participantToken: string;
}

export class SwipeCreatePayload {
  @IsUUID()
  movieId: string;

  @IsEnum(SwipeDecisionDto)
  decision: SwipeDecisionDto;
}

export class FinalSelectPayload {
  @IsUUID()
  movieId: string;
}
