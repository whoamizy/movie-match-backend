import { Module } from '@nestjs/common';
import { MoviesModule } from '../movies/movies.module';
import { ParticipantsModule } from '../participants/participants.module';
import { PreferencesModule } from '../preferences/preferences.module';
import { SessionsModule } from '../sessions/sessions.module';
import { SwipesModule } from '../swipes/swipes.module';
import { SessionsGateway } from './sessions.gateway';

@Module({
  imports: [
    ParticipantsModule,
    SessionsModule,
    PreferencesModule,
    MoviesModule,
    SwipesModule,
  ],
  providers: [SessionsGateway],
})
export class RealtimeModule {}
