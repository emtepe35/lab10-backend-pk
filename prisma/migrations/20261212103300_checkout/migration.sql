-- Lab 09, rozszerzenie: checkout transakcyjny (SQL z `prisma migrate diff` + wlasne ograniczenia).

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "requestKey" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "Order_userId_requestKey_key" ON "Order"("userId", "requestKey");

-- numery zamowien z checkoutu: ORD-000100, ORD-000101, ... (ORD-000001..099 zostaja dla fixture seeda);
-- sekwencja nie powtarza wartosci, a UNIQUE na "number" i tak pilnuje unikalnosci
CREATE SEQUENCE "order_number_seq" AS INTEGER MINVALUE 100 MAXVALUE 999999 START WITH 100;
