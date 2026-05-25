import {
  ExecutionContext,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server } from 'node:http';
import request from 'supertest';
import { ParticipantTokenGuard } from '../src/common/guards/participant-token.guard';
import { MoviesController } from '../src/movies/movies.controller';
import { MoviesService } from '../src/movies/movies.service';

describe('movies REST contract', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MoviesController],
      providers: [
        {
          provide: MoviesService,
          useValue: {
            getGenres: jest.fn().mockResolvedValue({
              genres: [{ id: 18, name: 'драма' }],
            }),
            getNextMovie: jest.fn().mockResolvedValue({ movie: null }),
            getPoster: jest.fn().mockImplementation((movieId: string) => {
              if (movieId === 'movie-with-poster') {
                return Promise.resolve({
                  bytes: new Uint8Array([1, 2, 3]),
                  contentType: 'image/jpeg',
                });
              }

              throw new NotFoundException('Movie poster not found');
            }),
          },
        },
      ],
    })
      .overrideGuard(ParticipantTokenGuard)
      .useValue({
        canActivate: jest.fn((context: ExecutionContext) => {
          const request = context
            .switchToHttp()
            .getRequest<{ participant?: unknown }>();
          request.participant = {
            id: 'participant-1',
            sessionId: 'session-1',
            isCreator: true,
            leftAt: null,
          };
          return true;
        }),
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns movie genres without a participant token', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer).get('/api/v1/movies/genres').expect(200, {
      genres: [{ id: 18, name: 'драма' }],
    });
  });

  it('returns null movie when there is no next movie', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/api/v1/sessions/session-1/movies/next')
      .set('Cookie', 'participantToken=participant-token')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual({ movie: null });
      });
  });

  it('returns a proxied poster without a participant token', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/api/v1/movies/movie-with-poster/poster')
      .expect('Content-Type', /image\/jpeg/)
      .expect('Cache-Control', 'public, max-age=86400')
      .expect(200);
  });

  it('returns not found for an unavailable poster', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/api/v1/movies/movie-without-poster/poster')
      .expect(404);
  });
});
