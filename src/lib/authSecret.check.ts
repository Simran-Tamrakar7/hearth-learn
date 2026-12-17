import assert from "node:assert/strict";
import { authSecret, seedAdminPassword } from "./authSecret.ts";

assert.equal(authSecret({ NEXTAUTH_SECRET: "  real  " }), "real");
assert.ok(authSecret({ NODE_ENV: "development" }), "dev gets a local secret");
assert.equal(authSecret({ NODE_ENV: "production" }), undefined, "prod never falls back");
assert.equal(authSecret({ VERCEL: "1" }), undefined, "vercel never falls back");

assert.equal(seedAdminPassword({ SEED_ADMIN_PASSWORD: "longenough" }), "longenough");
assert.equal(seedAdminPassword({ NODE_ENV: "production" }), null, "prod has no default admin password");
assert.equal(seedAdminPassword({ NODE_ENV: "production", SEED_ADMIN_PASSWORD: "short" }), null);
assert.ok(seedAdminPassword({ NODE_ENV: "development" }), "dev keeps a default");

console.log("authSecret.check ok");
