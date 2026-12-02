import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

// jedna instancja klienta na proces (także po przeładowaniach modułów w dev)
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Klient tworzony leniwie: brak DATABASE_URL zgłasza się dopiero przy odczycie (awaria), nie przy imporcie. */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("Brak zmiennej DATABASE_URL");
    globalForPrisma.prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  }
  return globalForPrisma.prisma;
}
