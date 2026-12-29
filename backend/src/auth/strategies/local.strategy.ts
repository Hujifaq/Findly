import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { AuthService, type AuthUser } from '../auth.service.js';
import { Request } from 'express';


@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {

  constructor(private readonly auth: AuthService) {
    super({ usernameField: 'email' , passReqToCallback: true });
  }


    async validate(
    req: Request,
    email: unknown,
    password: unknown,
  ): Promise<AuthUser> {
    const user =
      typeof email === 'string' && typeof password === 'string'
        ? await this.auth.validateUser(email, password)
        : null;

    if (!user) {
      if (typeof email === 'string') {
        await this.auth.recordFailedLogin(email, req.ip ?? 'unknown');
      }
      throw new UnauthorizedException('Invalid email or password');
    }
    return user;
  }
}