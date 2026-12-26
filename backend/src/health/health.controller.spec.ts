import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongooseHealthIndicator, TerminusModule } from '@nestjs/terminus';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { HealthController } from './health.controller.js';
import { PostgresHealthIndicator } from './postgres.health.js';
import { RedisHealthIndicator } from './redis.health.js';

const up = async (key: string) => ({ [key]: { status: 'up' as 'up' | 'down' } });
const down = async (key: string) => ({ [key]: { status: 'down' as const } });

describe('GET /health', () => {
  let app: INestApplication<App>;
  const redis = { isHealthy: vi.fn(up) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [
        { provide: PostgresHealthIndicator, useValue: { isHealthy: up } },
        { provide: RedisHealthIndicator, useValue: redis },
      ],
    })
      .overrideProvider(MongooseHealthIndicator)
      .useValue({ pingCheck: (key: string) => ({ withTimeout: () => up(key) }) })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 when every service is up', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.body.status).toBe('ok');
    expect(Object.keys(res.body.details)).toEqual(
      expect.arrayContaining(['postgres', 'mongodb', 'redis']),
    );
  });

  it('returns 503 when redis is down', async () => {
    redis.isHealthy.mockImplementationOnce(down);

    const res = await request(app.getHttpServer()).get('/health').expect(503);

    expect(res.body.error.redis.status).toBe('down');
  });
});