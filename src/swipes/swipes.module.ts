import { Module } from '@nestjs/common';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { MatchesModule } from '../matches/matches.module';
import { MoviesModule } from '../movies/movies.module';
import { ParticipantsModule } from '../participants/participants.module';
import { SessionsModule } from '../sessions/sessions.module';
import { SwipesController } from './swipes.controller';
import { SwipesRepository } from './swipes.repository';
import { SwipesService } from './swipes.service';

@Module({
  imports: [MatchesModule, MoviesModule, ParticipantsModule, SessionsModule],
  controllers: [SwipesController],
  providers: [ParticipantTokenGuard, SwipesRepository, SwipesService],
  exports: [SwipesRepository, SwipesService],
})
export class SwipesModule {}
