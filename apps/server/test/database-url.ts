// A separate database, so running the tests never wipes your dev data.
export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? 'postgresql://certtrack:certtrack@localhost:5439/certtrack_test';
