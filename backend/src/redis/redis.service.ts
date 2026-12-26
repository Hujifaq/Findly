import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
    private readonly logger = new Logger(RedisService.name);
    private readonly client: Redis;

    constructor(config: ConfigService) {
        this.client = new Redis(config.getOrThrow<string>('REDIS_URL'), {
            maxRetriesPerRequest: 1
        });
        this.client.on('error', (err) => {
            this.logger.error(`Redis error: ${err.message}`, err.stack);
        });
    }

    get(key: string){
        return this.client.get(key);
    }

    async set(key: string, value: string, ttlSeconds: number){
        await this.client.set(key, value, 'EX', ttlSeconds);
    }

    async del(key: string){
        await this.client.del(key);
    }

    ping(){
        return this.client.ping();
    }

    async onModuleDestroy() {
        await this.client.quit();
    }


}
