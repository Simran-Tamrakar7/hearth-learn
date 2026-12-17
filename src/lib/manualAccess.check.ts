import assert from "node:assert/strict";
import { canCreateManual, canDeleteManual, canEditManual, canViewManual, cleanManualData, manualDataError } from "./manualAccess.ts";

const admin = { id: "a", isAdmin: true, canCreate: true, canEdit: true, canDelete: true };
const alice = { id: "u1", isAdmin: false, canCreate: true, canEdit: true, canDelete: true };
const bob = { id: "u2", isAdmin: false, canCreate: true, canEdit: true, canDelete: true };
const reader = { id: "u3", isAdmin: false, canCreate: false, canEdit: false, canDelete: false };

const builtin = { source: "BUILTIN", visibility: "SHARED", ownerId: null };
const shared = { source: "USER", visibility: "SHARED", ownerId: "a" };
const alicePrivate = { source: "USER", visibility: "PRIVATE", ownerId: "u1" };

// shared: everyone reads, only admin changes, builtin never deleted
for (const u of [admin, alice, bob, reader]) assert.ok(canViewManual(u, shared) && canViewManual(u, builtin));
assert.ok(canEditManual(admin, builtin) && canEditManual(admin, shared));
assert.ok(!canEditManual(alice, shared) && !canEditManual(alice, builtin));
assert.ok(!canDeleteManual(admin, builtin));
assert.ok(canDeleteManual(admin, shared) && !canDeleteManual(alice, shared));

// private: owner + admin only
assert.ok(canViewManual(alice, alicePrivate) && canViewManual(admin, alicePrivate));
assert.ok(!canViewManual(bob, alicePrivate) && !canViewManual(reader, alicePrivate));
assert.ok(canEditManual(alice, alicePrivate) && !canEditManual(bob, alicePrivate));
assert.ok(canDeleteManual(alice, alicePrivate) && !canDeleteManual(bob, alicePrivate));
assert.ok(!canEditManual({ ...alice, canEdit: false }, alicePrivate), "owner still needs Edit permission");

// creating
assert.ok(canCreateManual(alice, "PRIVATE") && !canCreateManual(alice, "SHARED"));
assert.ok(canCreateManual(admin, "SHARED") && !canCreateManual(reader, "PRIVATE"));

// payload validation
assert.equal(manualDataError({ title: "x", chapters: [{ id: "a" }, { id: "b" }] }, { requireChapters: true }), null);
assert.match(String(manualDataError({ title: "x", chapters: [{ id: "a" }, { id: "a" }] }, { requireChapters: true })), /Duplicate/);
assert.match(String(manualDataError({ chapters: [] }, { requireChapters: true })), /title/);
assert.deepEqual(cleanManualData({ title: "t", visibility: "SHARED", ownerId: "x", version: 9 }), { title: "t" });

console.log("manualAccess.check ok");
