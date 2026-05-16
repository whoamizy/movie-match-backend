import { Module } from '@nestjs/common';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantsModule } from '../participants/participants.module';
import { SessionsModule } from '../sessions/sessions.module';
import { PreferencesController } from './preferences.controller';
import { PreferencesRepository } from './preferences.repository';
import { PreferencesService } from './preferences.service';

@Module({
  imports: [ParticipantsModule, SessionsModule],
  controllers: [PreferencesController],
  providers: [ParticipantTokenGuard, PreferencesRepository, PreferencesService],
  exports: [PreferencesRepository, PreferencesService],
})
export class PreferencesModule {}
