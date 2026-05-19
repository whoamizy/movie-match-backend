import { ConfigType } from '@nestjs/config';
import { poiskinoConfig } from '../config/poiskino.config';
import { PoiskinoClient } from './poiskino.client';

describe('PoiskinoClient', () => {
  const config: ConfigType<typeof poiskinoConfig> = {
    baseUrl: 'https://poiskino.test',
    apiKey: 'test-api-key',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('limits movie search to movies and cartoons by default', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ docs: [] }), {
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new PoiskinoClient(config);

    await expect(
      client.searchMovies({
        genres: [],
      }),
    ).resolves.toEqual([]);

    const url = fetchMock.mock.calls[0]?.[0];
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).pathname).toBe('/v1.5/movie');
    expect((url as URL).searchParams.getAll('type')).toEqual([
      'movie',
      'cartoon',
    ]);
    expect((url as URL).searchParams.get('limit')).toBe('10');
  });

  it('keeps search criteria with default movie types', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ docs: [] }), {
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new PoiskinoClient(config);

    await expect(
      client.searchMovies({
        genres: ['драма', 'комедия'],
        minRating: 7,
        releaseYearFrom: 2000,
        releaseYearTo: 2020,
      }),
    ).resolves.toEqual([]);

    const url = fetchMock.mock.calls[0]?.[0] as URL;
    expect(url.searchParams.getAll('type')).toEqual(['movie', 'cartoon']);
    expect(url.searchParams.getAll('genres.name')).toEqual([
      'драма',
      'комедия',
    ]);
    expect(url.searchParams.get('rating.kp')).toBe('7-10');
    expect(url.searchParams.get('year')).toBe('2000-2020');
  });

  it('requests genre possible values by field', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([{ name: 'драма', slug: 'drama' }]), {
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new PoiskinoClient(config);

    await expect(client.getGenres()).resolves.toEqual([
      { name: 'драма', slug: 'drama' },
    ]);

    const url = fetchMock.mock.calls[0]?.[0];
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).pathname).toBe('/v1/movie/possible-values-by-field');
    expect((url as URL).searchParams.get('field')).toBe('genres.name');
    expect(fetchMock.mock.calls[0]?.[1]).toEqual({
      headers: {
        'X-API-KEY': 'test-api-key',
        accept: 'application/json',
      },
    });
  });

  it('does not request genres without an API key', async () => {
    const fetchMock = jest.spyOn(global, 'fetch');
    const client = new PoiskinoClient({
      ...config,
      apiKey: '',
    });

    await expect(client.getGenres()).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns an empty genre list for failed responses', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new PoiskinoClient(config);

    await expect(client.getGenres()).resolves.toEqual([]);
  });

  it('returns an empty genre list for non-JSON responses', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response('ok', {
        headers: { 'content-type': 'text/plain' },
      }),
    );
    const client = new PoiskinoClient(config);

    await expect(client.getGenres()).resolves.toEqual([]);
  });
});
