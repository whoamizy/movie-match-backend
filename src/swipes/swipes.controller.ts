import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentParticipant } from '../common/decorators/current-participant.decorator';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantContext } from '../common/types/participant-context.type';
import { CreateSwipeDto } from './dto/create-swipe.dto';
import { SwipesService } from './swipes.service';

@Controller('sessions/:sessionId/swipes')
@UseGuards(ParticipantTokenGuard)
export class SwipesController {
  constructor(private readonly swipesService: SwipesService) {}

  @Post()
  async create(
    @Param('sessionId') sessionId: string,
    @CurrentParticipant() participant: ParticipantContext,
    @Body() dto: CreateSwipeDto,
  ) {
    return this.swipesService.create(sessionId, participant, dto);
  }
}
