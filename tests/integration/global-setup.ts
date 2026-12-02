import { migrateDeploy, recreateTestDatabase, testDatabaseUrl } from "../helpers/test-db";

// przed testami integracyjnymi: pusta baza *_test + zapisane migracje
export default async function setup() {
  const url = testDatabaseUrl();
  await recreateTestDatabase(url);
  migrateDeploy(url);
}
