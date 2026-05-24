import { buildParticipantTokenCookieOptions } from './participant-token-cookie';

describe('buildParticipantTokenCookieOptions', () => {
  it('allows a production cookie on cross-site HTTPS requests', () => {
    expect(buildParticipantTokenCookieOptions('production')).toMatchObject({
      httpOnly: true,
      sameSite: 'none',
      secure: true,
    });
  });

  it('keeps local development cookies compatible with HTTP', () => {
    expect(buildParticipantTokenCookieOptions('development')).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
    });
  });
});
