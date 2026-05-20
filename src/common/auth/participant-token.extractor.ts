import { PARTICIPANT_TOKEN_COOKIE_NAME } from './participant-token-cookie';

export type TokenHeaders = Record<string, string | string[] | undefined>;

export function extractParticipantTokenFromCookieHeader(
  headers: TokenHeaders,
): string | undefined {
  return extractCookieValue(
    firstHeaderValue(headers.cookie),
    PARTICIPANT_TOKEN_COOKIE_NAME,
  );
}

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function extractCookieValue(
  cookieHeader: string | undefined,
  name: string,
): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }

  const cookies = cookieHeader.split(';');
  for (const cookie of cookies) {
    const [rawName, ...rawValueParts] = cookie.trim().split('=');
    if (rawName !== name) {
      continue;
    }

    const rawValue = rawValueParts.join('=');
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return undefined;
}
