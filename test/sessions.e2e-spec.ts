import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Test } from '@nestjs/testing';
import { Server } from 'node:http';
import request from 'supertest';
import { SessionStatus } from '@prisma/client';
import { appConfig } from '../src/config/app.config';
import { ParticipantsModule } from '../src/participants/participants.module';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { SessionsModule } from '../src/sessions/sessions.module';

describe('sessions REST contract', () => {
  let app: INestApplication;
  const sessions = new Map<string, any>();
  const participants: any[] = [];
  const sessionPreferences: any[] = [];
  const movies = new Map<string, any>();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [appConfig],
        }),
        EventEmitterModule.forRoot(),
        PrismaModule,
        ParticipantsModule,
        SessionsModule,
      ],
    })
      .overrideProvider(PrismaService)
      .useValue({
        session: {
          create: jest.fn(({ data }: { data: { inviteCode: string } }) => {
            const session = {
              id: `session-${sessions.size + 1}`,
              inviteCode: data.inviteCode,
              status: SessionStatus.WAITING,
              finalMovieId: null,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            sessions.set(session.id, session);
            return Promise.resolve(session);
          }),
          findUnique: jest.fn(
            ({ where }: { where: { id?: string; inviteCode?: string } }) => {
              if (where.id) {
                return Promise.resolve(sessions.get(where.id) ?? null);
              }

              return Promise.resolve(
                [...sessions.values()].find(
                  (session) => session.inviteCode === where.inviteCode,
                ) ?? null,
              );
            },
          ),
          update: jest.fn(
            ({ where, data }: { where: { id: string }; data: any }) => {
              const session = sessions.get(where.id);
              const updated = { ...session, ...data, updatedAt: new Date() };
              sessions.set(where.id, updated);
              return Promise.resolve(updated);
            },
          ),
        },
        participant: {
          create: jest.fn(({ data }: { data: any }) => {
            const participant = {
              id: `participant-${participants.length + 1}`,
              sessionId: data.sessionId,
              tokenHash: data.tokenHash,
              isCreator: data.isCreator ?? false,
              leftAt: data.leftAt ?? null,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            participants.push(participant);
            return Promise.resolve(participant);
          }),
          findUnique: jest.fn(
            ({ where }: { where: { id?: string; tokenHash?: string } }) => {
              if (where.id) {
                return Promise.resolve(
                  participants.find(
                    (participant) => participant.id === where.id,
                  ) ?? null,
                );
              }

              return Promise.resolve(
                participants.find(
                  (participant) => participant.tokenHash === where.tokenHash,
                ) ?? null,
              );
            },
          ),
          count: jest.fn(
            ({ where }: { where: { sessionId: string; leftAt?: null } }) =>
              Promise.resolve(
                participants.filter(
                  (participant) =>
                    participant.sessionId === where.sessionId &&
                    (where.leftAt !== null || participant.leftAt === null),
                ).length,
              ),
          ),
        },
        sessionPreference: {
          findFirst: jest.fn(
            ({
              where,
            }: {
              where: { sessionId: string; participantId: string };
            }) =>
              Promise.resolve(
                sessionPreferences.find(
                  (preferences) =>
                    preferences.sessionId === where.sessionId &&
                    preferences.participantId === where.participantId,
                ) ?? null,
              ),
          ),
          count: jest.fn(({ where }: { where: { sessionId: string } }) =>
            Promise.resolve(
              sessionPreferences.filter((preferences) => {
                const participant = participants.find(
                  (item) => item.id === preferences.participantId,
                );

                return (
                  preferences.sessionId === where.sessionId &&
                  participant?.leftAt === null
                );
              }).length,
            ),
          ),
        },
        movie: {
          findUnique: jest.fn(({ where }: { where: { id: string } }) =>
            Promise.resolve(movies.get(where.id) ?? null),
          ),
        },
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
    await app.close();
  });

  it('creates a room and lets the second participant join it', async () => {
    const httpServer = app.getHttpServer() as Server;
    const createResponse = await request(httpServer)
      .post('/api/v1/sessions')
      .send({})
      .expect(201);

    expect(createResponse.body.sessionId).toBe('session-1');
    expect(createResponse.body.participantToken).toBeUndefined();
    expect(createResponse.body.participant).not.toHaveProperty('nickname');
    expect(createResponse.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringContaining('participantToken=')]),
    );
    expect(createResponse.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringContaining('HttpOnly')]),
    );

    const joinResponse = await request(httpServer)
      .post(`/api/v1/sessions/${createResponse.body.inviteCode}/join`)
      .send({})
      .expect(201);

    expect(joinResponse.body.sessionId).toBe('session-1');
    expect(joinResponse.body.status).toBe(SessionStatus.READY);
    expect(joinResponse.body.participantToken).toBeUndefined();
    expect(joinResponse.body.participant).not.toHaveProperty('nickname');
    expect(joinResponse.headers['set-cookie']).toEqual(
      expect.arrayContaining([expect.stringContaining('participantToken=')]),
    );
  });

  it('restores the current session from participant cookie', async () => {
    const httpServer = app.getHttpServer() as Server;
    const createResponse = await request(httpServer)
      .post('/api/v1/sessions')
      .send({})
      .expect(201);
    const setCookieHeader: unknown = createResponse.headers['set-cookie'];
    const participantCookie = Array.isArray(setCookieHeader)
      ? setCookieHeader[0]
      : setCookieHeader;
    if (typeof participantCookie !== 'string') {
      throw new Error('Expected participant cookie to be set');
    }

    const currentResponse = await request(httpServer)
      .get('/api/v1/sessions/current')
      .set('Cookie', participantCookie)
      .expect(200);

    expect(currentResponse.body).toEqual({
      sessionId: createResponse.body.sessionId,
      inviteCode: createResponse.body.inviteCode,
      inviteLink: createResponse.body.inviteLink,
      participantsCount: 1,
      status: SessionStatus.WAITING,
      participant: {
        id: 'participant-3',
        isCreator: true,
      },
    });
  });

  it('rejects current session requests without participant token', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer).get('/api/v1/sessions/current').expect(401);
  });

  it('rejects current session requests with header-only participant tokens', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/api/v1/sessions/current')
      .set('Authorization', 'Bearer participant-token')
      .expect(401);

    await request(httpServer)
      .get('/api/v1/sessions/current')
      .set('x-participant-token', 'participant-token')
      .expect(401);
  });

  it('returns selection state from participant cookie', async () => {
    const httpServer = app.getHttpServer() as Server;
    const createResponse = await request(httpServer)
      .post('/api/v1/sessions')
      .send({})
      .expect(201);
    const setCookieHeader: unknown = createResponse.headers['set-cookie'];
    const participantCookie = Array.isArray(setCookieHeader)
      ? setCookieHeader[0]
      : setCookieHeader;
    if (typeof participantCookie !== 'string') {
      throw new Error('Expected participant cookie to be set');
    }

    const joinResponse = await request(httpServer)
      .post(`/api/v1/sessions/${createResponse.body.inviteCode}/join`)
      .send({})
      .expect(201);

    const filtersResponse = await request(httpServer)
      .get(`/api/v1/sessions/${createResponse.body.sessionId}/selection-state`)
      .set('Cookie', participantCookie)
      .expect(200);

    expect(filtersResponse.body).toEqual({
      stage: 'FILTERS',
      preferences: null,
      matchedMovie: null,
    });

    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const updatedAt = new Date('2026-01-02T00:00:00.000Z');
    sessionPreferences.push({
      id: 'preferences-1',
      sessionId: createResponse.body.sessionId,
      participantId: createResponse.body.participant.id,
      genreIds: [18],
      excludedGenreIds: [],
      minRating: 7,
      releaseYearFrom: 2000,
      createdAt,
      updatedAt,
    });

    const waitingPartnerResponse = await request(httpServer)
      .get(`/api/v1/sessions/${createResponse.body.sessionId}/selection-state`)
      .set('Cookie', participantCookie)
      .expect(200);

    expect(waitingPartnerResponse.body).toEqual({
      stage: 'WAITING_PARTNER_FILTERS',
      preferences: {
        id: 'preferences-1',
        sessionId: createResponse.body.sessionId,
        participantId: createResponse.body.participant.id,
        genreIds: [18],
        excludedGenreIds: [],
        minRating: 7,
        releaseYearFrom: 2000,
        createdAt: createdAt.toISOString(),
        updatedAt: updatedAt.toISOString(),
      },
      matchedMovie: null,
    });

    sessionPreferences.push({
      id: 'preferences-2',
      sessionId: createResponse.body.sessionId,
      participantId: joinResponse.body.participant.id,
      genreIds: [18],
      excludedGenreIds: [],
      minRating: 7,
      releaseYearFrom: 2000,
      createdAt,
      updatedAt,
    });

    const choosingResponse = await request(httpServer)
      .get(`/api/v1/sessions/${createResponse.body.sessionId}/selection-state`)
      .set('Cookie', participantCookie)
      .expect(200);

    expect(choosingResponse.body.stage).toBe('CHOOSING');

    movies.set('movie-1', {
      id: 'movie-1',
      poiskinoId: 'pk-1',
      title: 'Схватка',
      originalTitle: 'Heat',
      description: 'A heist movie',
      posterUrl: 'https://example.com/poster.jpg',
      rating: 8.2,
      releaseYear: 1995,
      durationMinutes: 170,
      genreIds: [80],
      genres: ['crime'],
      payload: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const sessionId = String(createResponse.body.sessionId);
    sessions.set(sessionId, {
      ...sessions.get(sessionId),
      status: SessionStatus.COMPLETED,
      finalMovieId: 'movie-1',
    });

    const matchedResponse = await request(httpServer)
      .get(`/api/v1/sessions/${createResponse.body.sessionId}/selection-state`)
      .set('Cookie', participantCookie)
      .expect(200);

    expect(matchedResponse.body.stage).toBe('MATCHED');
    expect(matchedResponse.body.matchedMovie).toEqual({
      id: 'movie-1',
      poiskinoId: 'pk-1',
      title: 'Схватка',
      originalTitle: 'Heat',
      description: 'A heist movie',
      posterUrl: 'https://example.com/poster.jpg',
      rating: 8.2,
      releaseYear: 1995,
      durationMinutes: 170,
      genres: ['crime'],
    });
  });

  it('rejects selection state requests without participant token', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/api/v1/sessions/session-1/selection-state')
      .expect(401);
  });

  it('returns a closed selection stage for a closed session', async () => {
    const httpServer = app.getHttpServer() as Server;
    const createResponse = await request(httpServer)
      .post('/api/v1/sessions')
      .send({})
      .expect(201);
    const setCookieHeader: unknown = createResponse.headers['set-cookie'];
    const participantCookie = Array.isArray(setCookieHeader)
      ? setCookieHeader[0]
      : setCookieHeader;
    if (typeof participantCookie !== 'string') {
      throw new Error('Expected participant cookie to be set');
    }

    const sessionId = String(createResponse.body.sessionId);
    sessions.set(sessionId, {
      ...sessions.get(sessionId),
      status: SessionStatus.CLOSED,
    });

    const response = await request(httpServer)
      .get(`/api/v1/sessions/${sessionId}/selection-state`)
      .set('Cookie', participantCookie)
      .expect(200);

    expect(response.body).toEqual({
      stage: 'CLOSED',
      preferences: null,
      matchedMovie: null,
    });
  });

  it('does not expose the manual close endpoint', async () => {
    const httpServer = app.getHttpServer() as Server;
    const createResponse = await request(httpServer)
      .post('/api/v1/sessions')
      .send({})
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/sessions/${createResponse.body.sessionId}/close`)
      .expect(404);
  });

  it('rejects a replacement participant after the original pair exists', async () => {
    const httpServer = app.getHttpServer() as Server;
    const createResponse = await request(httpServer)
      .post('/api/v1/sessions')
      .send({})
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/sessions/${createResponse.body.inviteCode}/join`)
      .send({})
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/sessions/${createResponse.body.inviteCode}/join`)
      .send({})
      .expect(409);
  });

  it('rejects nickname when creating a room', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .post('/api/v1/sessions')
      .send({ nickname: 'Legacy' })
      .expect(400);
  });

  it('rejects nickname when joining a room', async () => {
    const httpServer = app.getHttpServer() as Server;
    const createResponse = await request(httpServer)
      .post('/api/v1/sessions')
      .send({})
      .expect(201);

    await request(httpServer)
      .post(`/api/v1/sessions/${createResponse.body.inviteCode}/join`)
      .send({ nickname: 'Legacy' })
      .expect(400);
  });
});
