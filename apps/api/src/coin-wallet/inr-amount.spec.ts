import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseInrAmountToPaise } from "./inr-amount";

test("parses INR values into exact paise", () => {
  assert.equal(parseInrAmountToPaise(1), 100);
  assert.equal(parseInrAmountToPaise(1.23), 123);
  assert.equal(parseInrAmountToPaise("123.4"), 12340);
  assert.equal(parseInrAmountToPaise("0.01"), 1);
});
test("rejects precision loss, malformed, non-positive and unsafe amounts", () => {
  for (const value of ["1.001", "1.005", "1e2", "01.00", "-1", "0", "NaN", Infinity, null, 1.001]) {
    assert.equal(parseInrAmountToPaise(value), null, String(value));
  }
});
