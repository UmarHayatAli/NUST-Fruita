// Before the end-to-end flows: rebuild the database with the demo data (spec 9), so every run
// starts from the same shop. It is the database the API uses (fruita, or fruita_test when
// NODE_ENV=test).
import { reset } from '../db/scripts/reset.js';
import { targetDatabase } from '../db/scripts/lib.js';

export default async function globalSetup() {
  await reset(targetDatabase(), { withSeed: true });
}
