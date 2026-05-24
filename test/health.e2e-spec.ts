import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server } from 'node:http';
import request from 'supertest';
import { HealthModule } from '../src/health/health.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('health REST contract', () => {
  let app: INestApplication;
  const queryRaw = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [HealthModule],
    })
      .overrideProvider(PrismaService)
      .useValue({ $queryRaw: queryRaw })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  beforeEach(() => {
    queryRaw.mockReset().mockResolvedValue([{ result: 1 }]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports liveness without querying the database', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/api/v1/health/live')
      .expect(200, { status: 'ok' });

    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('reports readiness when the database is available', async () => {
    const httpServer = app.getHttpServer() as Server;

    await request(httpServer)
      .get('/api/v1/health/ready')
      .expect(200, { status: 'ok', database: 'available' });

    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('reports service unavailability when the database is unavailable', async () => {
    const httpServer = app.getHttpServer() as Server;
    queryRaw.mockRejectedValueOnce(new Error('database unavailable'));

    await request(httpServer)
      .get('/api/v1/health/ready')
      .expect(503)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          status: 'error',
          database: 'unavailable',
        });
      });
  });
});
