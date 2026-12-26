import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { hash } from 'argon2';
import type { UserEntity } from '../users/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import type { RegisterDto } from './dto/register.dto.js';

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}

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
}