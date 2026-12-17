import assert from "node:assert/strict";
import { findTitleClash, slugifyManualTitle, uniqueManualSlug, validateNewManual } from "./addManual.ts";

assert.equal(slugifyManualTitle("  Hello, World! "), "hello-world");
assert.equal(slugifyManualTitle("!!!"), "manual");

assert.equal(uniqueManualSlug("user-a", []), "user-a");
assert.equal(uniqueManualSlug("user-a", ["user-a"]), "user-a-2");
assert.equal(uniqueManualSlug("user-a", ["user-a", "user-a-2"]), "user-a-3");

const existing = [{ slug: "cypress", title: "Cypress" }];
assert.equal(findTitleClash(" cypress ", existing)?.slug, "cypress");
assert.equal(findTitleClash("", existing), undefined);

assert.deepEqual(validateNewManual({ title: "My manual", coverImage: "" }, existing), {});
assert.ok(validateNewManual({ title: "  ", coverImage: "" }, existing).title);
assert.ok(validateNewManual({ title: "CYPRESS", coverImage: "" }, existing).title);
assert.ok(validateNewManual({ title: "x".repeat(81), coverImage: "" }, existing).title);
assert.ok(validateNewManual({ title: "Ok", coverImage: "not a url" }, existing).coverImage);
assert.equal(validateNewManual({ title: "Ok", coverImage: "https://x.test/a.png" }, existing).coverImage, undefined);

console.log("addManual.check: ok");
