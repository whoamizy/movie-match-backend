import { Module } from '@nestjs/common';
import { ParticipantsModule } from '../participants/participants.module';
import { SelectionStateRepository } from './selection-state.repository';
import { SessionsController } from './sessions.controller';
import { SessionsRepository } from './sessions.repository';
import { SessionsService } from './sessions.service';

@Module({
  imports: [ParticipantsModule],
  controllers: [SessionsController],
  providers: [SelectionStateRepository, SessionsRepository, SessionsService],
  exports: [SessionsRepository, SessionsService],
})
export class SessionsModule {}
