import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { ParticipantContext } from '../types/participant-context.type';

export const CurrentParticipant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ParticipantContext => {
    const request = ctx.switchToHttp().getRequest<{ participant: ParticipantContext }>();
    return request.participant;
  },
);
