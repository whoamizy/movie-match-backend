import { Module } from '@nestjs/common';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { MoviesModule } from '../movies/movies.module';
import { ParticipantsModule } from '../participants/participants.module';
import { SessionsModule } from '../sessions/sessions.module';
import { MatchesController } from './matches.controller';
import { MatchesRepository } from './matches.repository';
import { MatchesService } from './matches.service';

@Module({
  imports: [MoviesModule, ParticipantsModule, SessionsModule],
  controllers: [MatchesController],
  providers: [ParticipantTokenGuard, MatchesRepository, MatchesService],
  exports: [MatchesRepository, MatchesService],
})
export class MatchesModule {}
