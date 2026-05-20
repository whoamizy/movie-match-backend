import { ConfigType } from '@nestjs/config';
import { tmdbConfig } from '../config/tmdb.config';
import { TmdbClient } from './tmdb.client';

describe('TmdbClient', () => {
  const config: ConfigType<typeof tmdbConfig> = {
    baseUrl: 'https://tmdb.test',
    accessToken: 'test-access-token',
    language: 'ru-RU',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('requests movie genres with bearer authentication and language', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ genres: [{ id: 18, name: 'драма' }] }), {
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new TmdbClient(config);

    await expect(client.getGenres()).resolves.toEqual([
      { id: 18, name: 'драма' },
    ]);

    const url = fetchMock.mock.calls[0]?.[0];
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).pathname).toBe('/3/genre/movie/list');
    expect((url as URL).searchParams.get('language')).toBe('ru-RU');
    expect(fetchMock.mock.calls[0]?.[1]).toEqual({
      headers: {
        Authorization: 'Bearer test-access-token',
        accept: 'application/json',
      },
    });
  });

  it('does not request genres without an access token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch');
    const client = new TmdbClient({
      ...config,
      accessToken: '',
    });

    await expect(client.getGenres()).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns an empty genre list for failed responses', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status_message: 'Unauthorized' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new TmdbClient(config);

    await expect(client.getGenres()).resolves.toEqual([]);
  });

  it('returns an empty genre list for non-JSON responses', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response('ok', {
        headers: { 'content-type': 'text/plain' },
      }),
    );
    const client = new TmdbClient(config);

    await expect(client.getGenres()).resolves.toEqual([]);
  });
});
