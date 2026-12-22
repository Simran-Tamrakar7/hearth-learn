import assert from "node:assert/strict";
import { seedDemoPassword, seedRefusal } from "./seedGuard.ts";

const ok = { DATABASE_URL: "file:./dev.db", SEED_CONFIRM: "yes" };
assert.equal(seedRefusal(ok), null);
assert.equal(seedRefusal({ ...ok, DATABASE_URL: "postgresql://u:p@localhost:5432/x" }), null);

assert.match(String(seedRefusal({ ...ok, NODE_ENV: "production" })), /production/);
assert.match(String(seedRefusal({ ...ok, VERCEL: "1" })), /production/);
assert.match(String(seedRefusal({ SEED_CONFIRM: "yes" })), /not set/);
assert.match(String(seedRefusal({ DATABASE_URL: "file:./dev.db" })), /SEED_CONFIRM/);
for (const url of ["postgresql://u:hunter2@ep-x-pooler.aws.neon.tech/db", "postgresql://u:hunter2@localhost.evil.com/db", "garbage"]) {
  const reason = String(seedRefusal({ ...ok, DATABASE_URL: url }));
  assert.match(reason, /not a local/);
  assert.ok(!reason.includes("hunter2"), "never prints the password");
}

assert.equal(seedDemoPassword({}), null);
assert.equal(seedDemoPassword({ SEED_DEMO_PASSWORD: "short" }), null);
assert.equal(seedDemoPassword({ SEED_DEMO_PASSWORD: "long-enough" }), "long-enough");

console.log("seedGuard.check ok");
