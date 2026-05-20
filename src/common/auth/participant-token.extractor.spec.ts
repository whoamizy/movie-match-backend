import { extractParticipantTokenFromCookieHeader } from './participant-token.extractor';

describe('extractParticipantTokenFromCookieHeader', () => {
  it('ignores a bearer token from authorization header', () => {
    expect(
      extractParticipantTokenFromCookieHeader({
        authorization: 'Bearer bearer-token',
      }),
    ).toBeUndefined();
  });

  it('ignores a token from x-participant-token header', () => {
    expect(
      extractParticipantTokenFromCookieHeader({
        'x-participant-token': 'header-token',
      }),
    ).toBeUndefined();
  });

  it('extracts a token from cookie header', () => {
    expect(
      extractParticipantTokenFromCookieHeader({
        cookie: 'theme=dark; participantToken=cookie-token; locale=en',
      }),
    ).toBe('cookie-token');
  });
});
