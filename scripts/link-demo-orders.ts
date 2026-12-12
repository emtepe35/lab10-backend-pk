// Rozszerzenie (historia): lokalne, kontrolowane powiązanie zamówień z fixture fikcyjnego użytkownika
// z rzeczywistym kontem auth (po jego pierwszym logowaniu przez GitHub). Nie jest dostępne z przeglądarki.
// Użycie: npx --no-install tsx scripts/link-demo-orders.ts <user_demo_1|user_demo_2> <e-mail konta GitHub>
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.ts";
import { DEMO_USERS } from "../prisma/seed-data.ts";

const [demoId, email] = process.argv.slice(2);
const url = process.env.DATABASE_URL;

async function main() {
  if (!url) throw new Error("Brak DATABASE_URL");
  if (!DEMO_USERS.some((u) => u.id === demoId)) {
    throw new Error(`Pierwszy argument musi być jednym z: ${DEMO_USERS.map((u) => u.id).join(", ")}`);
  }
  if (!email) throw new Error("Podaj e-mail zalogowanego użytkownika (konto GitHub)");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const target = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, accounts: { where: { providerId: "github" }, select: { id: true } } },
    });
    // tylko konto utworzone przez Better Auth po logowaniu (ma powiązane konto GitHub)
    if (!target || target.accounts.length === 0) throw new Error(`Brak użytkownika auth z kontem GitHub dla ${email} – najpierw zaloguj się w aplikacji`);

    const { count } = await prisma.order.updateMany({ where: { userId: demoId }, data: { userId: target.id } });
    console.log(`Przypisano ${count} zamówień z ${demoId} do ${target.name} (${target.id}).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
