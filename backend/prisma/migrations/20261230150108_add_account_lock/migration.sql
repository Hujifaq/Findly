-- AlterTable
ALTER TABLE "users" ADD COLUMN     "lockResetAt" TIMESTAMP(3),
ADD COLUMN     "lockedUntil" TIMESTAMP(3);
