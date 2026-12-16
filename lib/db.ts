import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import pg from "pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

// jedna instancja klienta na proces (także po przeładowaniach modułów w dev);
// na Vercel każda instancja funkcji ma własną pulę, więc limit puli mnożony jest przez liczbę instancji
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// mała pula na instancję: suma po instancjach musi zmieścić się w limicie poolera/bazy (zob. README, Lab 10)
const POOL_MAX = Number(process.env.DATABASE_POOL_MAX ?? 5);

/** Klient tworzony leniwie: brak DATABASE_URL zgłasza się dopiero przy odczycie (awaria), nie przy imporcie. */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("Brak zmiennej DATABASE_URL");
    // TLS wynika z sslmode w adresie (verify-full u dostawcy); weryfikacja certyfikatu pozostaje włączona
    const pool = new pg.Pool({ connectionString, max: POOL_MAX, idleTimeoutMillis: 5_000 });
    // Fluid Compute: zamyka bezczynne połączenia przed uśpieniem instancji (poza Vercel bez efektu)
    attachDatabasePool(pool);
    globalForPrisma.prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  }
  return globalForPrisma.prisma;
}
