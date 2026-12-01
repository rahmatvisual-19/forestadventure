import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { __forestAdventurePrisma?: PrismaClient };

export const prisma = globalForPrisma.__forestAdventurePrisma ?? new PrismaClient();

if (!globalForPrisma.__forestAdventurePrisma) {
  globalForPrisma.__forestAdventurePrisma = prisma;
}
