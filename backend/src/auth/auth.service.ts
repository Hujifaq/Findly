import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { UserEntity } from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import type { RegisterDto } from './dto/register.dto.js';
import { JwtService } from '@nestjs/jwt';
import { hash, verify } from 'argon2';
import type { Role } from '../generated/prisma/client.js';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';

export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 วันนน
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000; // 15 นาที
const LOCK_MS = 30 * 60_000; // 30 นาที

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export interface AuthUser {
    id: string;
    role: Role;
}

@Injectable()
export class AuthService {

  private readonly dummyHash = hash('dummy-password-for-timing');

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async recordFailedLogin(email: string, ip: string): Promise<void> {
    const normalized = email.trim().toLowerCase().slice(0, 254);
    await this.prisma.loginAttempt.create({
      data: { email: normalized, ip },
    });
    await this.lockIfTooManyFailures(normalized);
  }

  private async lockIfTooManyFailures(email: string): Promise<void> {
    const user = await this.users.findByEmailForAuth(email);
    if (!user || this.isLocked(user)) return;

    const windowStart = Date.now() - FAILURE_WINDOW_MS;
    const since = new Date(Math.max(windowStart, user.lockResetAt?.getTime() ?? 0));
    const failures = await this.prisma.loginAttempt.count({
      where: { email, createdAt: { gte: since } },
    });

    if (failures >= MAX_FAILURES) {
      await this.users.update(user.id, {
        lockedUntil: new Date(Date.now() + LOCK_MS),
      });
      
    }   
  }

   private isLocked(user: { lockedUntil: Date | null }): boolean {
      return user.lockedUntil !== null && user.lockedUntil > new Date();
    }

  async register(dto: RegisterDto): Promise<UserEntity> {
    const passwordHash = await hash(dto.password);

    try {
      return await this.users.create({
        email: dto.email,
        name: dto.name,
        passwordHash,
      });
    } catch (error) {
      if (error instanceof ConflictException) {
        throw new BadRequestException('Registration failed');
      }
      throw error;
    }
  }

   async validateUser(
    email: string,
    password: string,
  ): Promise<AuthUser | null> {
    const user = await this.users.findByEmailForAuth(email);
    const passwordMatches = await verify(
      user?.passwordHash ?? (await this.dummyHash),
      password,
    );

    if (!user?.passwordHash || !passwordMatches || user.isBlocked || this.isLocked(user)) {
      return null;
    }
    return { id: user.id, role: user.role };
  }

  // ออก token + refresh token
  async login(user: AuthUser) {
    const accessToken = await this.jwt.signAsync({
        sub: user.id,
        role: user.role,
    });

    const refreshToken = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
        data: {
            userId: user.id,
            tokenHash: sha256(refreshToken),
            expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
        },
    });
    return { accessToken, refreshToken };
  }

  // หมุ่น Token ใหม่ ทำให้ใช้อันเก่าได้ครั้งเดียว
  async refresh(token: string | undefined) {
    const stored = token 
        ? await this.prisma.refreshToken.findUnique({
            where: { tokenHash: sha256(token)},
            include: { user: true},
        })
        : null;
         if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const { count } = await this.prisma.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
    });


    // ถ้า count เป็น 0 แสดงว่า token นี้ถูกใช้ไปแล้ว ยกเลิกtokenของuser
    if (count === 0) {
        await this.prisma.refreshToken.updateMany({
            where: { userId: stored.userId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        throw new UnauthorizedException('Invalid refresh token');
    }
    if (stored.expiresAt < new Date() || stored.user.isBlocked) {
      throw new UnauthorizedException('Invalid refresh token');
    }
     return this.login({ id: stored.user.id, role: stored.user.role});   
    }

    async logout(token: string | undefined): Promise<void> {
        if(!token) return;
        await this.prisma.refreshToken.updateMany({
            where: {tokenHash: sha256(token), revokedAt: null},
            data: { revokedAt: new Date() },
        });
    }
  }

