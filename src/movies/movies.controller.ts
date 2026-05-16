import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentParticipant } from '../common/decorators/current-participant.decorator';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantContext } from '../common/types/participant-context.type';
import { MoviesService } from './movies.service';

@Controller('sessions/:sessionId/movies')
@UseGuards(ParticipantTokenGuard)
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Get('next')
  async next(
    @Param('sessionId') sessionId: string,
    @CurrentParticipant() participant: ParticipantContext,
  ) {
    return this.moviesService.getNextMovie(sessionId, participant);
  }
}
