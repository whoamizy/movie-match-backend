import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import {
  buildParticipantTokenCookieOptions,
  PARTICIPANT_TOKEN_COOKIE_NAME,
} from '../common/auth/participant-token-cookie';
import { CurrentParticipant } from '../common/decorators/current-participant.decorator';
import { ParticipantTokenGuard } from '../common/guards/participant-token.guard';
import { ParticipantContext } from '../common/types/participant-context.type';
import { CreateSessionDto } from './dto/create-session.dto';
import { JoinSessionDto } from './dto/join-session.dto';
import { SessionResponse } from './dto/session-response.dto';
import { SessionsService } from './sessions.service';

@Controller('sessions')
export class SessionsController {
  constructor(
    private readonly sessionsService: SessionsService,
    private readonly configService: ConfigService,
  ) {}

  @Post()
  async create(
    @Body() dto: CreateSessionDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponse> {
    const result = await this.sessionsService.create(dto);
    this.setParticipantTokenCookie(response, result.participantToken);
    return result.session;
  }

  @Post(':inviteCode/join')
  async join(
    @Param('inviteCode') inviteCode: string,
    @Body() dto: JoinSessionDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SessionResponse> {
    const result = await this.sessionsService.join(inviteCode, dto);
    this.setParticipantTokenCookie(response, result.participantToken);
    return result.session;
  }

  @Get('current')
  @UseGuards(ParticipantTokenGuard)
  async current(
    @CurrentParticipant() participant: ParticipantContext,
  ): Promise<SessionResponse> {
    return this.sessionsService.getCurrent(participant);
  }

  @Post(':sessionId/leave')
  @UseGuards(ParticipantTokenGuard)
  async leave(
    @Param('sessionId') sessionId: string,
    @CurrentParticipant() participant: ParticipantContext,
  ): Promise<{ status: string; participantsCount: number }> {
    return this.sessionsService.leave(sessionId, participant);
  }

  @Post(':sessionId/close')
  @UseGuards(ParticipantTokenGuard)
  async close(
    @Param('sessionId') sessionId: string,
    @CurrentParticipant() participant: ParticipantContext,
  ): Promise<{ status: string }> {
    return this.sessionsService.close(sessionId, participant);
  }

  private setParticipantTokenCookie(
    response: Response,
    participantToken: string,
  ): void {
    response.cookie(
      PARTICIPANT_TOKEN_COOKIE_NAME,
      participantToken,
      buildParticipantTokenCookieOptions(
        this.configService.get<string>('app.nodeEnv'),
      ),
    );
  }
}
