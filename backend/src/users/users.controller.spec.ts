import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { JwtStrategy } from '../auth/strategies/jwt.strategy.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

const secret = 'test-secret-at-least-32-characters!';

describe('GET /users', () => {
  let app: INestApplication<App>;
  const users = { findAll: vi.fn().mockResolvedValue([]) };
  const jwt = new JwtService({ secret });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        JwtStrategy,
        { provide: UsersService, useValue: users },
        { provide: ConfigService, useValue: { getOrThrow: () => secret } },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  beforeEach(() => {
    users.findAll.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  const getUsers = (role: string) =>
    request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${jwt.sign({ sub: '1', role })}`);

  it('returns 401 without a token', async () => {
    await request(app.getHttpServer()).get('/users').expect(401);
    expect(users.findAll).not.toHaveBeenCalled();
  });

  it('returns 403 for a customer', async () => {
    await getUsers('customer').expect(403);
    expect(users.findAll).not.toHaveBeenCalled();
  });

  it('lets an admin list users', async () => {
    await getUsers('admin').expect(200);
    expect(users.findAll).toHaveBeenCalled();
  });
});