import type { AuthProvider, Role, User } from '../../generated/prisma/client.js';

export class UserEntity implements Omit<User, 'passwordHash'> {

    id: string;
    email: string;
    name: string;
    role: Role;
    provider: AuthProvider;
    isBlocked: boolean;
    createdAt: Date;
    updatedAt: Date;
    lockedUntil: Date | null;
    lockResetAt: Date | null;
}