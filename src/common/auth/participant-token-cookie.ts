import { CookieOptions } from 'express';

export const PARTICIPANT_TOKEN_COOKIE_NAME = 'participantToken';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function buildParticipantTokenCookieOptions(
  nodeEnv?: string,
): CookieOptions {
  const isProduction = nodeEnv === 'production';

  return {
    httpOnly: true,
    sameSite: isProduction ? 'none' : 'lax',
    secure: isProduction,
    path: '/',
    maxAge: THIRTY_DAYS_MS,
  };
}
