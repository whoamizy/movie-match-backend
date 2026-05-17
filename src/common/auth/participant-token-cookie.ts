import { CookieOptions } from 'express';

export const PARTICIPANT_TOKEN_COOKIE_NAME = 'participantToken';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function buildParticipantTokenCookieOptions(
  nodeEnv?: string,
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: nodeEnv === 'production',
    path: '/',
    maxAge: THIRTY_DAYS_MS,
  };
}
