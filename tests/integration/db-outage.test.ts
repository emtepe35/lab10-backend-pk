import { AsyncLocalStorage } from "node:async_hooks";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { afterAll, expect, it, vi } from "vitest";

// Awaria bazy przy POPRAWNEJ sesji: aplikacja (lib/auth.ts i moduły danych) łączy się z niedostępną bazą,
// a cookie z prawdziwą sesją tworzy testowa instancja na działającej bazie testowej.
// Oczekiwane: kontrolowany błąd (nie "niezalogowany", nie pusty koszyk, nie sukces).

const request = vi.hoisted(() => ({ store: null as unknown as AsyncLocalStorage<Headers> }));
vi.mock("next/headers", async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  request.store = new AsyncLocalStorage<Headers>();
  return {
    headers: async () => request.store.getStore() ?? new Headers(),
    cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => {}, delete: () => {} }),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db", async () => {
  const { createTestClient } = await import("../helpers/test-db");
  const broken = createTestClient("postgresql://nobody:nothing@127.0.0.1:1/none_test");
  return { getPrisma: () => broken };
});

const { addProductAction } = await import("@/app/basket/actions");
const { getCurrentUserId } = await import("@/lib/session");
const { sharedAuthOptions } = await import("@/lib/auth-options");
const { createTestClient, resetTestData } = await import("../helpers/test-db");

const prisma = createTestClient();
const testAuth = betterAuth({ ...sharedAuthOptions(), database: prismaAdapter(prisma, { provider: "postgresql" }), plugins: [testUtils()] });

afterAll(async () => {
  await prisma.$disconnect();
});

it("niedostępna baza przy poprawnej sesji: odczyt rzuca (error.tsx), akcja zwraca server_error", async () => {
  await resetTestData(prisma);
  const t = (await testAuth.$context).test;
  const user = await t.saveUser(t.createUser({ email: "outage@example.test" }));
  const { headers } = await t.login({ userId: user.id });

  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    // strona /basket: wyjątek trafia do error boundary zamiast widoku "zaloguj się" lub pustego koszyka
    await expect(request.store.run(headers, () => getCurrentUserId())).rejects.toThrow();
    const fd = new FormData();
    fd.set("productId", "1");
    const r = await request.store.run(headers, () => addProductAction(null, fd));
    expect(r).toMatchObject({ ok: false, code: "server_error" });
  } finally {
    errors.mockRestore();
  }
});
