import { Body, Controller, Param, Post } from '@nestjs/common';
import { CreateSessionDto } from './dto/create-session.dto';
import { JoinSessionDto } from './dto/join-session.dto';
import { SessionResponse } from './dto/session-response.dto';
import { SessionsService } from './sessions.service';

@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post()
  async create(@Body() dto: CreateSessionDto): Promise<SessionResponse> {
    return this.sessionsService.create(dto);
  }

  @Post(':inviteCode/join')
  async join(
    @Param('inviteCode') inviteCode: string,
    @Body() dto: JoinSessionDto,
  ): Promise<SessionResponse> {
    return this.sessionsService.join(inviteCode, dto);
  }
}
