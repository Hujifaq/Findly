import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { UserEntity } from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import type { RegisterDto } from './dto/register.dto.js';
import { JwtService } from '@nestjs/jwt';
import { hash, verify } from 'argon2';
import type { Role } from '../generated/prisma/client.js';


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
  ) {}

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

    if (!user?.passwordHash || !passwordMatches || user.isBlocked) {
      return null;
    }
    return { id: user.id, role: user.role };
  }

  // ③ ออก token
  async login(user: AuthUser): Promise<{ accessToken: string }> {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    });
    return { accessToken };
  }
}
