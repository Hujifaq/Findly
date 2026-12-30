import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UserEntity } from './entities/user.entity.js';

const omit = { passwordHash: true } as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.UserCreateInput): Promise<UserEntity> {
    try {
      return await this.prisma.user.create({
        data: { ...data, email: data.email.toLowerCase() },
        omit,
      });
    } catch (error) {
      this.handleError(error);
    }
  }

  findAll(): Promise<UserEntity[]> {
    return this.prisma.user.findMany({ omit, orderBy: { createdAt: 'desc' } });
  }

  async findOne(id: string): Promise<UserEntity> {
    const user = await this.prisma.user.findUnique({ where: { id }, omit });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  findByEmail(email: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      omit,
    });
  }

  async update(id: string, data: Prisma.UserUpdateInput): Promise<UserEntity> {
    try {
      return await this.prisma.user.update({ where: { id }, data, omit });
    } catch (error) {
      this.handleError(error);
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.user.delete({ where: { id } });
    } catch (error) {
      this.handleError(error);
    }
  }

  private handleError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new ConflictException('Email already exists');
      }
      if (error.code === 'P2025') {
        throw new NotFoundException('User not found');
      }
    }
    throw error;
  }

  findByEmailForAuth(email: string){
    return this.prisma.user.findUnique({
        where: { email: email.toLowerCase() },
    })
  }

  unlock(id: string): Promise<UserEntity> {
    return this.update(id, { lockedUntil: null, lockResetAt: new Date() });
  }
}