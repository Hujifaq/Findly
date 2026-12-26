import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { AuthService, type AuthUser } from '../auth.service.js';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {

  constructor(private readonly auth: AuthService) {
    super({ usernameField: 'email' });
  }


  async validate(email: unknown, password: unknown): Promise<AuthUser> {
    const user =
      typeof email === 'string' && typeof password === 'string'
        ? await this.auth.validateUser(email, password)
        : null;

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return user;
  }
}