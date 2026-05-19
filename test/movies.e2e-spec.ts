import { INestApplication, ValidationPipe } from '@nestjs/common';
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
              genres: [{ name: 'драма', slug: 'drama' }],
            }),
          },
        },
      ],
    })
      .overrideGuard(ParticipantTokenGuard)
      .useValue({ canActivate: jest.fn(() => false) })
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
      genres: [{ name: 'драма', slug: 'drama' }],
    });
  });
});
