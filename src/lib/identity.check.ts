import assert from "node:assert/strict";
import { maskEmail, normalizePhone, parseIdentifier } from "./identity.ts";

const env = { PHONE_DEFAULT_COUNTRY_CODE: "977" };
assert.equal(normalizePhone("9812345678", env), "+9779812345678");
assert.equal(normalizePhone("098-1234-5678", env), "+9779812345678", "leading 0 dropped");
assert.equal(normalizePhone("+977 981 234 5678", env), "+9779812345678");
assert.equal(normalizePhone("00977-9812345678", env), "+9779812345678");
assert.equal(normalizePhone("(415) 555-0100", { PHONE_DEFAULT_COUNTRY_CODE: "1" }), "+14155550100");
assert.equal(normalizePhone("12", env), null, "too short");
assert.equal(normalizePhone("98123abc", env), null, "letters");
assert.equal(normalizePhone("98+12345678", env), null, "plus in the middle");

assert.deepEqual(parseIdentifier("You@Example.com", env), { kind: "email", value: "You@Example.com" });
assert.deepEqual(parseIdentifier("admin", env), { kind: "username", value: "admin" });
assert.deepEqual(parseIdentifier(" 9812345678 ", env), { kind: "phone", value: "+9779812345678" });
assert.equal(parseIdentifier("bad@", env), null);
assert.equal(parseIdentifier("   ", env), null);

assert.equal(maskEmail("simran@gmail.com"), "s****n@gmail.com");
assert.equal(maskEmail("ab@x.io"), "a*@x.io");

console.log("identity.check ok");
