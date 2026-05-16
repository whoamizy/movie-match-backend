import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ParticipantsService } from '../../participants/participants.service';

@Injectable()
export class ParticipantTokenGuard implements CanActivate {
  constructor(private readonly participantsService: ParticipantsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      participant?: unknown;
    }>();
    const token = this.extractToken(request.headers);

    if (!token) {
      throw new UnauthorizedException('Participant token is required');
    }

    const participant = await this.participantsService.validateToken(token);
    request.participant = participant;
    return true;
  }

  private extractToken(
    headers: Record<string, string | string[] | undefined>,
  ): string | undefined {
    const authorization = headers.authorization;
    const rawAuthorization = Array.isArray(authorization)
      ? authorization[0]
      : authorization;

    if (rawAuthorization?.startsWith('Bearer ')) {
      return rawAuthorization.slice('Bearer '.length);
    }

    const headerToken = headers['x-participant-token'];
    return Array.isArray(headerToken) ? headerToken[0] : headerToken;
  }
}
