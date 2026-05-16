import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { CurrentParticipant } from '../common/decorators/current-participant.decorator';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantContext } from '../common/types/participant-context.type';
import { MatchesService } from './matches.service';

@Controller('sessions/:sessionId/matches')
@UseGuards(ParticipantTokenGuard)
export class MatchesController {
  constructor(private readonly matchesService: MatchesService) {}

  @Get()
  async list(
    @Param('sessionId') sessionId: string,
    @CurrentParticipant() participant: ParticipantContext,
  ) {
    return this.matchesService.list(sessionId, participant);
  }
}
