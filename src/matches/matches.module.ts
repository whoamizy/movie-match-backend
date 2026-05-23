import { Module } from '@nestjs/common';
import { MoviesModule } from '../movies/movies.module';
import { MatchesRepository } from './matches.repository';
import { MatchesService } from './matches.service';

@Module({
  imports: [MoviesModule],
  providers: [MatchesRepository, MatchesService],
  exports: [MatchesService],
})
export class MatchesModule {}
