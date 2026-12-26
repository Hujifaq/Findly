import { ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaModule } from '../src/prisma/prisma.module.js';
import { UsersModule } from '../src/users/users.module.js';
import { UsersService } from '../src/users/users.service.js';

describe('UsersService (real database)', () => {
  let moduleRef: TestingModule;
  let users: UsersService;
  const email = `test-${Date.now()}@example.com`;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        UsersModule,
      ],
    }).compile();
    users = moduleRef.get(UsersService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('creates, reads, updates and deletes a user', async () => {
    const created = await users.create({ email, name: 'Test' });
    expect(created).toMatchObject({
      email,
      role: 'customer',
      provider: 'local',
      isBlocked: false,
    });
    expect(created).not.toHaveProperty('passwordHash');

    await expect(users.create({ email, name: 'Again' })).rejects.toThrow(
      ConflictException,
    );

    const updated = await users.update(created.id, { isBlocked: true });
    expect(updated.isBlocked).toBe(true);

    await users.remove(created.id);
    await expect(users.findOne(created.id)).rejects.toThrow(NotFoundException);
  });
});