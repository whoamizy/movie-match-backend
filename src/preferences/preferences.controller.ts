import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import { CurrentParticipant } from '../common/decorators/current-participant.decorator';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantContext } from '../common/types/participant-context.type';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { PreferencesService } from './preferences.service';

@Controller('sessions/:sessionId/preferences')
@UseGuards(ParticipantTokenGuard)
export class PreferencesController {
  constructor(private readonly preferencesService: PreferencesService) {}

  @Patch()
  async update(
    @Param('sessionId') sessionId: string,
    @CurrentParticipant() participant: ParticipantContext,
    @Body() dto: UpdatePreferencesDto,
  ) {
    return this.preferencesService.update(sessionId, participant, dto);
  }
}
