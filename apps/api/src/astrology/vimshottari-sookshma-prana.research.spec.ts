import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVimshottariSookshmaPranaPreview } from "./vimshottari-sookshma-prana.research";

const input = {
  mahadashaLord:"Ketu" as const,
  mahadashaStartUtc:"2020-01-01T00:00:00.000Z",
  mahadashaEndUtc:"2026-11-25T00:00:00.000Z",
  yearLengthDays:360,
};

test("generates nested Sookshma and Prana sequences for a full Mahadasha", () => {
  const result = calculateVimshottariSookshmaPranaPreview(input);
  assert.equal(result.releaseStatus,"research_only");
  assert.equal(result.sookshma.length,81);
  assert.equal(result.prana.length,729);
  assert.equal(result.sookshma[0].parentLord,"Ketu");
  assert.equal(result.sookshma[0].childLord,"Ketu");
  assert.equal(result.prana[0].childLord,"Ketu");
  assert.equal(result.sookshma[0].startUtc,input.mahadashaStartUtc);
  assert.equal(result.sookshma.at(-1)?.endUtc,input.mahadashaEndUtc);
  assert.equal(result.prana[0].startUtc,input.mahadashaStartUtc);
  assert.equal(result.prana.at(-1)?.endUtc,input.mahadashaEndUtc);
});

test("clips lower-level periods without changing theoretical boundaries", () => {
  const clipStartUtc = "2021-01-01T00:00:00.000Z";
  const clipEndUtc = "2021-02-01T00:00:00.000Z";
  const result = calculateVimshottariSookshmaPranaPreview({ ...input, clipStartUtc, clipEndUtc });
  assert.ok(result.sookshma.length > 0);
  assert.ok(result.prana.length > 0);
  assert.ok(result.sookshma.every(p => p.startUtc >= clipStartUtc && p.endUtc <= clipEndUtc));
  assert.ok(result.prana.every(p => p.startUtc >= clipStartUtc && p.endUtc <= clipEndUtc));
  assert.ok(result.sookshma.some(p => p.theoreticalStartUtc < p.startUtc || p.theoreticalEndUtc > p.endUtc));
});

test("rejects invalid and reversed Mahadasha or clip boundaries", () => {
  assert.throws(() => calculateVimshottariSookshmaPranaPreview({ ...input, mahadashaEndUtc:input.mahadashaStartUtc }), /after start/);
  assert.throws(() => calculateVimshottariSookshmaPranaPreview({ ...input, clipStartUtc:"2022-01-01T00:00:00.000Z", clipEndUtc:"2021-01-01T00:00:00.000Z" }), /Clip end/);
  assert.throws(() => calculateVimshottariSookshmaPranaPreview({ ...input, mahadashaStartUtc:"not-a-date" }), /canonical UTC/);
});
