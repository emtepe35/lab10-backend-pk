import { AsyncLocalStorage } from "node:async_hooks";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Warstwa chroniona (Server Actions) z wiarygodnym kontekstem sesji:
// - sesje i podpisane cookie tworzy osobna, TYLKO testowa instancja Better Auth z pluginem testUtils
//   (nie ma go w lib/auth.ts, więc nie istnieje publiczne obejście logowania),
// - weryfikuje je produkcyjne `auth` z lib/auth.ts (ta sama baza testowa i sekret testowy z vitest.config),
// - nagłówki bieżącego "żądania" podaje mock next/headers z AsyncLocalStorage (jak zakres żądania w Next).

const request = vi.hoisted(() => ({ store: null as unknown as AsyncLocalStorage<Headers>, broken: false }));

vi.mock("next/headers", async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  request.store = new AsyncLocalStorage<Headers>();
  return {
    headers: async () => request.store.getStore() ?? new Headers(),
    cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => {}, delete: () => {} }),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));
vi.mock("@/lib/db", async () => {
  const { createTestClient } = await import("../helpers/test-db");
  const client = createTestClient();
  // "awaria bazy" dla operacji koszyka: klient na nieistniejący port (sesję auth nadal czyta działający klient)
  const broken = createTestClient("postgresql://nobody:nothing@127.0.0.1:1/none_test");
  return { getPrisma: () => (request.broken ? broken : client) };
});

const { addProductAction, checkoutAction, removeItemAction, setQuantityAction } = await import("@/app/basket/actions");
const { auth } = await import("@/lib/auth");
const { sharedAuthOptions } = await import("@/lib/auth-options");
const { getPrisma } = await import("@/lib/db");
const { getCartForUser } = await import("@/lib/cart/repository");
const { getOrderForUser, listOrdersForUser } = await import("@/lib/orders/repository");
const { createTestProducts, resetTestData } = await import("../helpers/test-db");

const prisma = getPrisma();
const testAuth = betterAuth({
  ...sharedAuthOptions(),
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  plugins: [testUtils()],
});

const P = 9201; // stan 10
const LAST = 9202; // stan 1

type Action = (prev: null, fd: FormData) => Promise<unknown>;
/** Rezultat akcji albo wyjątek przekierowania (mock redirect). */
type Outcome = { ok?: boolean; code?: string; field?: string; message?: string; url?: string };
/** Wywołanie akcji tak, jak zrobiłby to dowolny klient HTTP: z własnymi nagłówkami i dowolnym FormData. */
const call = (action: Action, headers: Headers, fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return request.store.run(headers, () => action(null, fd)) as Promise<Outcome>;
};
const items = () => prisma.cartItem.findMany({ orderBy: { id: "asc" }, include: { cart: { select: { userId: true } } } });

let userA: string, userB: string, headersA: Headers, headersB: Headers;

async function login(userId: string) {
  return (await (await testAuth.$context).test.login({ userId })).headers;
}

beforeAll(async () => {
  await resetTestData(prisma);
  const t = (await testAuth.$context).test;
  userA = (await t.saveUser(t.createUser({ name: "Użytkownik A", email: "a@example.test" }))).id;
  userB = (await t.saveUser(t.createUser({ name: "Użytkownik B", email: "b@example.test" }))).id;
});
beforeEach(async () => {
  request.broken = false;
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.session.deleteMany();
  await createTestProducts(prisma, [
    { id: P, amount: 10, price: 4_999 },
    { id: LAST, amount: 1, price: 150_000 },
  ]);
  headersA = await login(userA);
  headersB = await login(userB);
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("tożsamość z sesji serwera", () => {
  it("poprawna sesja: koszyk należy do użytkownika z sesji", async () => {
    expect(await call(addProductAction, headersA, { productId: String(P) })).toMatchObject({ ok: true });
    expect((await items()).map((i) => i.cart.userId)).toEqual([userA]);
    expect((await auth.api.getSession({ headers: headersA }))?.user.id).toBe(userA);
  });

  it("dodatkowe pola userId/cartId w żądaniu są ignorowane (właściciel tylko z sesji)", async () => {
    await call(addProductAction, headersB, { productId: String(P) });
    const bCart = await prisma.cart.findUniqueOrThrow({ where: { userId: userB } });
    await call(addProductAction, headersA, { productId: String(P), userId: userB, cartId: String(bCart.id) });
    expect((await items()).map((i) => [i.cart.userId, i.quantity])).toEqual([
      [userB, 1],
      [userA, 1],
    ]);
  });
});

describe("brak i koniec sesji: odmowa bez zmiany danych", () => {
  const cases: [string, () => Promise<Headers>][] = [
    ["bez cookie", async () => new Headers()],
    ["fałszywy cookie", async () => new Headers({ cookie: "better-auth.session_token=fake-token.fake-signature" })],
    [
      "token B z podrobionym podpisem",
      async () => {
        const token = (await prisma.session.findFirstOrThrow({ where: { userId: userB } })).token;
        return new Headers({ cookie: `better-auth.session_token=${token}.AAAA` });
      },
    ],
    [
      "sesja unieważniona w bazie",
      async () => {
        await prisma.session.deleteMany({ where: { userId: userA } });
        return headersA;
      },
    ],
    [
      "sesja wygasła",
      async () => {
        await prisma.session.updateMany({ where: { userId: userA }, data: { expiresAt: new Date(Date.now() - 1000) } });
        return headersA;
      },
    ],
    [
      "po wylogowaniu",
      async () => {
        await auth.api.signOut({ headers: headersA });
        return headersA;
      },
    ],
  ];

  it.each(cases)("%s", async (_n, makeHeaders) => {
    await call(addProductAction, headersB, { productId: String(P) }); // dane B do ewentualnego ataku
    const bItem = (await items())[0];
    const headers = await makeHeaders();
    const before = await items();

    for (const [action, fields] of [
      [addProductAction, { productId: String(P) }],
      [setQuantityAction, { itemId: String(bItem.id), quantity: "5" }],
      [removeItemAction, { itemId: String(bItem.id) }],
      [checkoutAction, { requestKey: crypto.randomUUID() }],
    ] as const) {
      expect(await call(action as Action, headers, fields)).toMatchObject({ ok: false, code: "unauthenticated" });
    }
    expect(await items()).toEqual(before);
    expect(await prisma.order.count()).toBe(0);
  });

  it("wylogowanie nie kasuje koszyka; ponowne logowanie go przywraca", async () => {
    await call(addProductAction, headersA, { productId: String(P) });
    await auth.api.signOut({ headers: headersA });
    expect(await auth.api.getSession({ headers: headersA })).toBeNull();
    const again = await login(userA);
    const session = await auth.api.getSession({ headers: again });
    expect((await getCartForUser(prisma, session!.user.id)).items.map((i) => i.productId)).toEqual([P]);
  });
});

describe("użytkownik A i dane B", () => {
  it("podmiana itemId na pozycję B: odmowa jak dla nieistniejącej, koszyk B bez zmian", async () => {
    await call(addProductAction, headersB, { productId: String(P) });
    await call(addProductAction, headersA, { productId: String(P) });
    const all = await items();
    const bItem = all.find((i) => i.cart.userId === userB)!;

    const foreign = await call(setQuantityAction, headersA, { itemId: String(bItem.id), quantity: "9" });
    const missing = await call(setQuantityAction, headersA, { itemId: "2000000000", quantity: "9" });
    expect(foreign).toEqual(missing);
    expect(foreign).toMatchObject({ ok: false, code: "not_found" });
    expect(await call(removeItemAction, headersA, { itemId: String(bItem.id) })).toMatchObject({ ok: false, code: "not_found" });
    expect(await items()).toEqual(all);
  });

  it("historia: A nie odczyta zamówienia B (ten sam wynik co dla nieistniejącego)", async () => {
    await call(addProductAction, headersB, { productId: String(P) });
    const redirectB = call(checkoutAction, headersB, { requestKey: crypto.randomUUID() });
    await expect(redirectB).rejects.toMatchObject({ message: "NEXT_REDIRECT" });
    const orderB = await prisma.order.findFirstOrThrow({ where: { userId: userB } });
    expect(await getOrderForUser(prisma, userA, orderB.id)).toBeNull();
    expect(await getOrderForUser(prisma, userA, 2_000_000_000)).toBeNull();
    expect(await listOrdersForUser(prisma, userA)).toEqual([]);
    expect((await getOrderForUser(prisma, userB, orderB.id))?.number).toBe(orderB.number);
  });
});

describe("walidacja i awaria w akcjach", () => {
  it.each(["0", "-1", "1.5", "100", "11"])("ilość %s: komunikat przy polu quantity, brak zmian", async (q) => {
    await call(addProductAction, headersA, { productId: String(P) });
    const before = await items();
    expect(await call(setQuantityAction, headersA, { itemId: String(before[0].id), quantity: q })).toMatchObject({
      ok: false,
      field: "quantity",
    });
    expect(await items()).toEqual(before);
  });

  it("niedostępna baza: kontrolowany błąd bez szczegółów, nie sukces", async () => {
    request.broken = true;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await call(addProductAction, headersA, { productId: String(P) });
    errors.mockRestore();
    expect(r).toEqual({ ok: false, code: "server_error", message: expect.not.stringMatching(/prisma|ECONNREFUSED|postgres/i) });
  });
});

describe("rozszerzenie: checkout transakcyjny", () => {
  it("tworzy zamówienie ze snapshotem, zmniejsza stan i czyści koszyk; to samo żądanie nie tworzy drugiego", async () => {
    await call(addProductAction, headersA, { productId: String(P) });
    await call(addProductAction, headersA, { productId: String(P) });
    const key = crypto.randomUUID();
    const first = await call(checkoutAction, headersA, { requestKey: key }).catch((e: Outcome) => e);
    const again = await call(checkoutAction, headersA, { requestKey: key }).catch((e: Outcome) => e);
    expect(first.url).toMatch(/^\/order-history\/\d+$/);
    expect(again.url).toBe(first.url);

    const orders = await prisma.order.findMany({ include: { items: true } });
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({ userId: userA, total: 9_998n, number: expect.stringMatching(/^ORD-\d{6}$/) });
    expect(orders[0].items[0]).toMatchObject({ productId: P, quantity: 2, unitPrice: 4_999, lineTotal: 9_998n, productCode: "TEST009201" });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: P } })).amount).toBe(8);
    expect(await items()).toEqual([]);

    // późniejsza zmiana ceny/nazwy nie zmienia historii
    await prisma.product.update({ where: { id: P }, data: { price: 1, name: "Inna nazwa" } });
    const details = await getOrderForUser(prisma, userA, orders[0].id);
    expect(details?.items[0]).toMatchObject({ productName: "Produkt testowy 9201", unitPrice: 4_999 });
  });

  it("równoległe ponowienie tego samego żądania: jedno zamówienie", async () => {
    await call(addProductAction, headersA, { productId: String(P) });
    const key = crypto.randomUUID();
    const results = await Promise.all([1, 2, 3].map(() => call(checkoutAction, headersA, { requestKey: key }).catch((e: Outcome) => e)));
    expect(new Set(results.map((r) => r.url)).size).toBe(1);
    expect(await prisma.order.count()).toBe(1);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: P } })).amount).toBe(9);
  });

  it("dwa zakupy ostatniej sztuki (A i B równolegle): dokładnie jeden się udaje", async () => {
    await call(addProductAction, headersA, { productId: String(LAST) });
    await call(addProductAction, headersB, { productId: String(LAST) });
    const results = await Promise.all([
      call(checkoutAction, headersA, { requestKey: crypto.randomUUID() }).catch((e: Outcome) => e),
      call(checkoutAction, headersB, { requestKey: crypto.randomUUID() }).catch((e: Outcome) => e),
    ]);
    expect(results.filter((r) => r instanceof Error && r.message === "NEXT_REDIRECT")).toHaveLength(1);
    expect(results.filter((r) => r?.code === "stock")).toHaveLength(1);
    expect(await prisma.order.count()).toBe(1);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: LAST } })).amount).toBe(0);
    expect(await prisma.cartItem.count()).toBe(1); // koszyk przegranego bez zmian
  });

  it("pusty koszyk i błędny klucz żądania: odmowa bez zamówienia", async () => {
    expect(await call(checkoutAction, headersA, { requestKey: crypto.randomUUID() })).toMatchObject({ ok: false, code: "empty" });
    expect(await call(checkoutAction, headersA, { requestKey: "nie-uuid" })).toMatchObject({ ok: false, code: "invalid" });
    expect(await prisma.order.count()).toBe(0);
  });
});
