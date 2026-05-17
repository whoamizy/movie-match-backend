import { extractParticipantTokenFromHeaders } from './participant-token.extractor';

describe('extractParticipantTokenFromHeaders', () => {
  it('extracts a bearer token from authorization header', () => {
    expect(
      extractParticipantTokenFromHeaders({
        authorization: 'Bearer bearer-token',
      }),
    ).toBe('bearer-token');
  });

  it('extracts a token from x-participant-token header', () => {
    expect(
      extractParticipantTokenFromHeaders({
        'x-participant-token': 'header-token',
      }),
    ).toBe('header-token');
  });

  it('extracts a token from cookie header', () => {
    expect(
      extractParticipantTokenFromHeaders({
        cookie: 'theme=dark; participantToken=cookie-token; locale=en',
      }),
    ).toBe('cookie-token');
  });
});
