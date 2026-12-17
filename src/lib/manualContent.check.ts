import assert from "node:assert/strict";
import { isSyncedManualKey, manualEditsKey } from "./manualContent.ts";

assert.ok(isSyncedManualKey("hearth_user_manuals_v1"));
assert.ok(isSyncedManualKey("hearth_hidden_manual_slugs"));
assert.ok(isSyncedManualKey("hearth_manual_categories"));
assert.ok(isSyncedManualKey(manualEditsKey("manual-playwright")));
assert.ok(!isSyncedManualKey("hearth_manual_custom_data_"), "empty id");
assert.ok(!isSyncedManualKey("hearth_manual_custom_data_../x"), "path chars");
assert.ok(!isSyncedManualKey("hearth_theme"), "not a manual key");
assert.ok(!isSyncedManualKey(42));
console.log("manualContent.check ok");
