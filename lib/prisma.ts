import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/app/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required.");
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

const adapter = new PrismaPg({ connectionString });

// In development, HMR can re-evaluate this module while keeping the old
// PrismaClient instance in globalThis. Check instanceof against the CURRENT
// PrismaClient class: if the cached instance is stale (created before
// `prisma generate` rewrote the class), instanceof returns false and we
// create a fresh client with the updated schema.
const cachedIsValid =
  globalForPrisma.prisma instanceof PrismaClient;

export const prisma: PrismaClient = cachedIsValid && globalForPrisma.prisma
  ? globalForPrisma.prisma
  : new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
