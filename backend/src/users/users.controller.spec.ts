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
    const users = {
    findAll: vi.fn().mockResolvedValue([]),
    unlock: vi.fn().mockResolvedValue({}),
  };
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
    users.unlock.mockClear();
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

    const id = '3f2b8c1e-9d4a-4b7e-8c2f-1a5d6e7f8a9b';

  const unlock = (role: string) =>
    request(app.getHttpServer())
      .patch(`/users/${id}/unlock`)
      .set('Authorization', `Bearer ${jwt.sign({ sub: '1', role })}`);

  it('does not let a customer unlock accounts', async () => {
    await unlock('customer').expect(403);
    expect(users.unlock).not.toHaveBeenCalled();
  });

  it('lets an admin unlock an account', async () => {
    await unlock('admin').expect(200);
    expect(users.unlock).toHaveBeenCalledWith(id);
  });
});