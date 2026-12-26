import { z } from 'zod';

export const envSchema = z.object({
    PORT: z.coerce.number().default(3000),
    DATABASE_URL: z.url(),
    MONGO_URI: z.string().startsWith('mongodb'),
    CORS_ORIGINS: z.string().min(1),
    REDIS_URL: z.url(),
    JWT_SECRET: z.string().min(32),

});