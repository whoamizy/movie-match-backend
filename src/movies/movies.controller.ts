import {
  Controller,
  Get,
  Param,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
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

  @Get('movies/:movieId/poster')
  async poster(
    @Param('movieId') movieId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const poster = await this.moviesService.getPoster(movieId);
    response.setHeader('Content-Type', poster.contentType);
    response.setHeader('Cache-Control', 'public, max-age=86400');

    return new StreamableFile(poster.bytes);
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
