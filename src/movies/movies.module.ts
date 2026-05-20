import { Module } from '@nestjs/common';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantsModule } from '../participants/participants.module';
import { PreferencesModule } from '../preferences/preferences.module';
import { SessionsModule } from '../sessions/sessions.module';
import { MoviesController } from './movies.controller';
import { MoviesRepository } from './movies.repository';
import { MoviesService } from './movies.service';
import { TmdbClient } from './tmdb.client';

@Module({
  imports: [ParticipantsModule, PreferencesModule, SessionsModule],
  controllers: [MoviesController],
  providers: [ParticipantTokenGuard, MoviesRepository, MoviesService, TmdbClient],
  exports: [MoviesRepository, MoviesService],
})
export class MoviesModule {}
