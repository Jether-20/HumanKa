import { PrismaNeon } from "@prisma/adapter-neon";

import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prismaClients: Map<typeof PrismaClient, PrismaClient> | undefined;
};

function createClient(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }),
  });
}

// In development, keep one client per generated client class so hot reloads
// reuse the connection pool, while `prisma generate` (a new class carrying the
// new schema) gets a fresh client. Never disconnect another class's client:
// the dev server loads this module separately for pages and for route
// handlers, each with its own PrismaClient class, and a bundle that loses its
// client keeps calling an ended pool ("Cannot use a pool after calling end on
// the pool"). Superseded clients close their idle connections on their own.
const development = process.env.NODE_ENV !== "production";
const clients = development ? (globalForPrisma.prismaClients ??= new Map()) : undefined;

export const prisma: PrismaClient = clients?.get(PrismaClient) ?? createClient();
clients?.set(PrismaClient, prisma);
