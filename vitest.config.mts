import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      // poza środowiskiem Next server-only rzuciłby błąd
      { find: "server-only", replacement: root("./tests/server-only-stub.ts") },
      { find: /^@\//, replacement: root("./") },
    ],
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/integration/global-setup.ts"], // pusta baza testowa + migrate deploy
    fileParallelism: false, // testy integracyjne dzielą jedną bazę
    testTimeout: 30_000,
    // testowa konfiguracja Better Auth (nadpisuje .env; prawdziwe sekrety nie są potrzebne w testach)
    env: {
      BETTER_AUTH_SECRET: "test-secret-only-for-vitest-0123456789abcdef",
      BETTER_AUTH_URL: "http://localhost:3000",
      GITHUB_CLIENT_ID: "test-client-id",
      GITHUB_CLIENT_SECRET: "test-client-secret",
    },
  },
});
