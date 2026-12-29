import { Body,
      Controller,
      Get,
      HttpCode, 
      Post, 
      Req, 
      Res, 
      UseGuards 
    } from '@nestjs/common';
import { REFRESH_TTL_MS } from './auth.service.js';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import { AuthService, type AuthUser } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import type { CookieOptions, Request, Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { ThrottlerGuard } from '@nestjs/throttler'


const REFRESH_COOKIE = 'refresh_token';

const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/auth',
};

const readRefreshCookie = (req: Request): string | undefined => req.cookies?.[REFRESH_COOKIE];

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }
  @UseGuards(ThrottlerGuard, AuthGuard('local'))
  @Post('login')
  @HttpCode(200)
  @ApiBody({ type: LoginDto })
  async login(
    @Req() red: Request & { user: AuthUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendTokens(res, await this.auth.login(red.user));
  }



  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.sendTokens(
      res,
      await this.auth.refresh(readRefreshCookie(req)),
    );
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logout(readRefreshCookie(req));
    res.clearCookie(REFRESH_COOKIE, cookieOptions);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiBearerAuth()
  me(@Req() req: Request & { user: AuthUser }) {
    return req.user;
  }


    private sendTokens(
    res: Response,
    tokens: { accessToken: string; refreshToken: string },
  ) {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...cookieOptions,
      maxAge: REFRESH_TTL_MS,
    });
    return { accessToken: tokens.accessToken };
  }
}