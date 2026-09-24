import { PrismaNeon } from "@prisma/adapter-neon";

import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaConstructor: typeof PrismaClient | undefined;
};

// Reuse the connection pool on ordinary hot reloads, but not after Prisma
// generates a new client class: old instances retain the old schema metadata.
const development = process.env.NODE_ENV !== "production";
const cached = development && globalForPrisma.prismaConstructor === PrismaClient
  ? globalForPrisma.prisma
  : undefined;

export const prisma = cached ?? new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }),
});

if (development) {
  const previous = globalForPrisma.prisma;
  globalForPrisma.prisma = prisma;
  globalForPrisma.prismaConstructor = PrismaClient;
  if (previous && previous !== prisma) {
    void previous.$disconnect().catch((error: unknown) => {
      console.error("[prisma:disconnect-stale-client]", error);
    });
  }
}
