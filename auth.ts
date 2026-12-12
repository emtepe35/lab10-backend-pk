// Konfiguracja tylko dla CLI Better Auth (npx --no-install auth generate --config ./auth.ts).
// CLI działa poza Next.js: .env ładuje dotenv, bez adaptera aplikacji i bez server-only.
// Konfiguracja runtime aplikacji jest w lib/auth.ts.
import "dotenv/config";
import { betterAuth } from "better-auth";
import { sharedAuthOptions } from "./lib/auth-options.ts";

export const auth = betterAuth(sharedAuthOptions());
