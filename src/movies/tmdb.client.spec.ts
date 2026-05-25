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

  it('requests discover movies with filters, page and bearer authentication', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          page: 2,
          total_pages: 3,
          results: [{ id: 550, title: 'Fight Club' }],
        }),
        {
          headers: { 'content-type': 'application/json' },
        },
      ),
    );
    const client = new TmdbClient(config);

    await expect(
      client.discoverMovies(
        {
          genreIds: [18, 35],
          minRating: 7,
          releaseYearFrom: 1999,
          releaseYearTo: 2026,
        },
        2,
      ),
    ).resolves.toEqual({
      page: 2,
      totalPages: 3,
      movies: [{ id: 550, title: 'Fight Club' }],
    });

    const url = fetchMock.mock.calls[0]?.[0];
    expect(url).toBeInstanceOf(URL);
    expect((url as URL).pathname).toBe('/3/discover/movie');
    expect((url as URL).searchParams.get('language')).toBe('ru-RU');
    expect((url as URL).searchParams.get('region')).toBe('RU');
    expect((url as URL).searchParams.get('page')).toBe('2');
    expect((url as URL).searchParams.get('include_adult')).toBe('false');
    expect((url as URL).searchParams.get('sort_by')).toBe('popularity.desc');
    expect((url as URL).searchParams.get('with_genres')).toBe('18|35');
    expect((url as URL).searchParams.get('vote_average.gte')).toBe('7');
    expect((url as URL).searchParams.get('primary_release_date.gte')).toBe(
      '1999-01-01',
    );
    expect((url as URL).searchParams.get('primary_release_date.lte')).toBe(
      '2026-12-31',
    );
    expect(fetchMock.mock.calls[0]?.[1]).toEqual({
      headers: {
        Authorization: 'Bearer test-access-token',
        accept: 'application/json',
      },
    });
  });

  it('does not request discover movies without an access token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch');
    const client = new TmdbClient({
      ...config,
      accessToken: '',
    });

    await expect(
      client.discoverMovies({ genreIds: [] }, 1),
    ).resolves.toEqual({
      page: 1,
      totalPages: 0,
      movies: [],
    });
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

  it('returns poster bytes and content type for image responses', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(bytes, {
        headers: { 'content-type': 'image/jpeg' },
      }),
    );
    const client = new TmdbClient(config);
    const url = new URL('https://image.tmdb.org/t/p/w500/poster.jpg');

    await expect(client.getPoster(url)).resolves.toEqual({
      bytes,
      contentType: 'image/jpeg',
    });
    expect(fetchMock).toHaveBeenCalledWith(url);
  });

  it('returns null when poster upstream does not return an image', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response('not found', {
        status: 404,
        headers: { 'content-type': 'text/plain' },
      }),
    );
    const client = new TmdbClient(config);

    await expect(
      client.getPoster(new URL('https://image.tmdb.org/t/p/w500/missing.jpg')),
    ).resolves.toBeNull();
  });
});
