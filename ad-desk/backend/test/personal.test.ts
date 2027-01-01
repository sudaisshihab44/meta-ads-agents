import assert from "node:assert/strict";
import { test } from "node:test";
import { findPersonal, redact, redactAll } from "../src/personal.ts";

test("finds contact details", () => {
  for (const s of ["a.b+c@shop.co.in", "+91 98765 43210", "+919876543210", "9876543210", "098765-43210", "+44 20 7946 0958", "(415) 555-0132", "415-555-0132", "4111 1111 1111 1111", "ABCPE1234F"]) assert.match(redact(`x ${s} y`), /^x \[[\w ]+ removed\] y$/, s);
});
test("leaves ad figures alone", () => {
  const rows = ["Candles Sales\tBroad women 25-40\t6900\t61000\t79000\t1.30%", "campaign id 120210987654321098, ad 23851234567890123", "spend 4100, reach 70000, 2026-12-20 to 2027-01-02", "₹1,20,000 and 9,876,543,210 impressions", "6900000.50 9876543210.5", "ROAS 2.55 CPA 471.18, 1735689600", "9:16 1080x1920 @glowcandles", "1234 5678 9012 3456"];
  for (const s of rows) { assert.equal(redact(s), s); assert.deepEqual(findPersonal(s), []); }
  const input = { url: "https://x.test/9876543210", ads: [{ text: "call 9876543210" }], n: 5 };
  assert.deepEqual(redactAll(input), { url: input.url, ads: [{ text: "call [phone number removed]" }], n: 5 });
});
