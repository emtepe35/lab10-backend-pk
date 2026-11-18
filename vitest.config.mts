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
  test: { include: ["tests/**/*.test.ts"] },
});
