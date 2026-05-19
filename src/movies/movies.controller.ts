import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentParticipant } from '../common/decorators/current-participant.decorator';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantContext } from '../common/types/participant-context.type';
import { MoviesService } from './movies.service';

@Controller()
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Get('movies/genres')
  async genres() {
    return this.moviesService.getGenres();
  }

  @Get('sessions/:sessionId/movies/next')
  @UseGuards(ParticipantTokenGuard)
  async next(
    @Param('sessionId') sessionId: string,
    @CurrentParticipant() participant: ParticipantContext,
  ) {
    return this.moviesService.getNextMovie(sessionId, participant);
  }
}
