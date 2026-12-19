import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  SWISS_MOSEPH_1982_1983_REFERENCE_MODEL,
  SWISS_MOSEPH_1982_1983_REFERENCE_ROOTS,
} from "./panchang-independent-root-reference";

test("independent screening reference pins its model and discloses time-scale limits", () => {
  assert.equal(SWISS_MOSEPH_1982_1983_REFERENCE_MODEL.version, "2.10.03");
  assert.deepEqual(SWISS_MOSEPH_1982_1983_REFERENCE_MODEL.flags, ["SEFLG_MOSEPH"]);
  assert.equal(SWISS_MOSEPH_1982_1983_REFERENCE_MODEL.siderealMode, "SE_SIDM_LAHIRI");
  assert.match(SWISS_MOSEPH_1982_1983_REFERENCE_MODEL.utcHandling, /no rigorous UT1-to-UTC correction/);
  assert.ok(SWISS_MOSEPH_1982_1983_REFERENCE_MODEL.limitations.some(item => /not JPL DE441/.test(item)));
});

test("all ten historical reference roots are uniquely identified and remain research-only", () => {
  assert.equal(SWISS_MOSEPH_1982_1983_REFERENCE_ROOTS.length, 10);
  assert.equal(new Set(SWISS_MOSEPH_1982_1983_REFERENCE_ROOTS.map(root => root.eventId)).size, 10);
  for (const root of SWISS_MOSEPH_1982_1983_REFERENCE_ROOTS) {
    assert.equal(root.researchOnly, true);
    assert.match(root.referenceUt1LabelledUtc, /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/);
    assert.ok(Number.isFinite(root.deltaSecondsFromPublishedCandidate));
    assert.ok(root.convention.length > 0);
  }
});
