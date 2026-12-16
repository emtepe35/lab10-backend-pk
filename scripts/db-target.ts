import "dotenv/config";

// Kontrola celu połączenia przed migracją/seedem: host, port, baza, rola i TLS – bez hasła.
const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error("Brak DATABASE_URL");
  process.exit(1);
}
const u = new URL(raw);
console.log(
  `DATABASE_URL -> host=${u.hostname} port=${u.port || 5432} db=${u.pathname.slice(1)} user=${decodeURIComponent(u.username)} sslmode=${u.searchParams.get("sslmode") ?? "(brak)"}`,
);
