import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ParticipantsService } from '../../participants/participants.service';
import {
  extractParticipantTokenFromHeaders,
  TokenHeaders,
} from '../auth/participant-token.extractor';

@Injectable()
export class ParticipantTokenGuard implements CanActivate {
  constructor(private readonly participantsService: ParticipantsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: TokenHeaders;
      participant?: unknown;
    }>();
    const token = extractParticipantTokenFromHeaders(request.headers);

    if (!token) {
      throw new UnauthorizedException('Participant token is required');
    }

    const participant = await this.participantsService.validateToken(token);
    request.participant = participant;
    return true;
  }
}
