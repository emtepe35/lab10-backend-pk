import "server-only";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { sharedAuthOptions } from "@/lib/auth-options";
import { getPrisma } from "@/lib/db";

// Instancja runtime: sesje w PostgreSQL przez istniejącego klienta Prisma z Lab 08 (bez drugiego klienta).
export const auth = betterAuth({
  ...sharedAuthOptions(),
  database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
  // ustawia cookies Better Auth także w Server Actions (np. przedłużenie sesji); musi być ostatni
  plugins: [nextCookies()],
});
