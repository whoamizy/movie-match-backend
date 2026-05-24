import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { appConfig } from './config/app.config';
import { tmdbConfig } from './config/tmdb.config';
import { validationSchema } from './config/validation.schema';
import { JsonLoggerService } from './common/logging/json-logger.service';
import { HealthModule } from './health/health.module';
import { MatchesModule } from './matches/matches.module';
import { MoviesModule } from './movies/movies.module';
import { ParticipantsModule } from './participants/participants.module';
import { PreferencesModule } from './preferences/preferences.module';
import { PrismaModule } from './prisma/prisma.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SessionsModule } from './sessions/sessions.module';
import { SwipesModule } from './swipes/swipes.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, tmdbConfig],
      validationSchema,
      validationOptions: {
        abortEarly: true,
        allowUnknown: true,
      },
    }),
    EventEmitterModule.forRoot(),
    PrismaModule,
    HealthModule,
    ParticipantsModule,
    SessionsModule,
    PreferencesModule,
    MoviesModule,
    MatchesModule,
    SwipesModule,
    RealtimeModule,
  ],
  providers: [JsonLoggerService],
})
export class AppModule {}
