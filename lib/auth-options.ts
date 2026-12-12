import type { BetterAuthOptions } from "better-auth";

// Wspólne ustawienia Better Auth: używa ich runtime (lib/auth.ts) i plik CLI (auth.ts w katalogu głównym).
// Bez server-only i bez adaptera, żeby CLI mógł je załadować poza Next.js.

/** Wymagana zmienna środowiskowa; brak = jawny błąd konfiguracji (bez maskowania przez rzutowanie typu). */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`Brak zmiennej środowiskowej ${name} (zob. .env.example)`);
  }
  return value;
}

export function sharedAuthOptions() {
  const secret = requireEnv("BETTER_AUTH_SECRET");
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET musi mieć co najmniej 32 znaki");

  return {
    secret,
    baseURL: requireEnv("BETTER_AUTH_URL"),
    socialProviders: {
      github: {
        clientId: requireEnv("GITHUB_CLIENT_ID"),
        clientSecret: requireEnv("GITHUB_CLIENT_SECRET"),
        // jawnie: profil + adres e-mail; bez uprawnień do repozytoriów
        disableDefaultScope: true,
        scope: ["read:user", "user:email"],
      },
    },
    session: {
      // wyłączone: każde getSession czyta sesję z bazy (unieważnienie działa od razu)
      cookieCache: { enabled: false },
    },
  } satisfies BetterAuthOptions;
}
