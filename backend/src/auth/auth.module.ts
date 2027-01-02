import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LocalStrategy } from './strategies/local.strategy.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { ThrottlerModule } from '@nestjs/throttler';
import { loginThrottle } from './login-throttle.js'
import { RedisService } from '../redis/redis.service.js';
import { RedisThrottlerStorage} from '../redis/redis-throttler.storage.js';

@Module({
  imports: [UsersModule,
    ThrottlerModule.forRootAsync({
      inject: [RedisService], // what is needed
      useFactory: (redisService: RedisService) => ({ // when we have it, we can use it to create the config
        throttlers: loginThrottle,
        storage: new RedisThrottlerStorage(redisService),
      }),
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '15m' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, LocalStrategy, JwtStrategy],
})
export class AuthModule {}