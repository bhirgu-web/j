import assert from "node:assert/strict";
import test from "node:test";
import { calculateCheshtaKendraBalaResearch, toShadbalaCheshtaComponentValue } from "./shadbala-cheshta-kendra.research";

test("calculates folded Cheshta Kendra Bala from 0 to 60 Virupas", () => {
  assert.equal(calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 0, conventionId: "test-v1",
  }).virupas, 0);
  assert.equal(calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 90, conventionId: "test-v1",
  }).virupas, 30);
  assert.equal(calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 180, conventionId: "test-v1",
  }).virupas, 60);
  assert.equal(calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 270, conventionId: "test-v1",
  }).virupas, 30);
  assert.equal(calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 360, conventionId: "test-v1",
  }).virupas, 0);
});

test("returns explicit research provenance and limitations", () => {
  const result = calculateCheshtaKendraBalaResearch({
    planet: "saturn",
    cheshtaKendraDegrees: 150,
    conventionId: "bphs-kendra-adapter-v1",
    sourceReferenceIds: ["bphs-ch27"],
  });
  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.component, "cheshta");
  assert.equal(result.virupas, 50);
  assert.deepEqual(result.sourceReferenceIds, ["bphs-ch27"]);
  assert.ok(result.warnings.some((warning) => warning.includes("supplied by the caller")));
});

test("rejects Sun and Moon substitutions, invalid angles and missing convention", () => {
  for (const planet of ["sun", "moon"] as const) {
    assert.throws(() => calculateCheshtaKendraBalaResearch({
      planet: planet as never, cheshtaKendraDegrees: 90, conventionId: "test-v1",
    }), /only for/);
  }
  assert.throws(() => calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: -1, conventionId: "test-v1",
  }), /within/);
  assert.throws(() => calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 361, conventionId: "test-v1",
  }), /within/);
  assert.throws(() => calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 90, conventionId: " ",
  }), /conventionId/);
});


test("adapts Cheshta Kendra Bala into the Shadbala component contract", () => {
  const result = calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 90, conventionId: "fixture-cheshta-v1",
    sourceReferenceIds: ["fixture:cheshta"],
  });
  const adapted = toShadbalaCheshtaComponentValue(result);
  assert.equal(adapted.virupas, result.virupas);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.deepEqual(adapted.sourceReferenceIds, ["fixture:cheshta"]);
  assert.throws(() => toShadbalaCheshtaComponentValue(null as any), /valid research-only Cheshta/);
});

test("rejects duplicate Cheshta Bala source references", () => {
  assert.throws(() => calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 90, conventionId: "fixture-v1",
    sourceReferenceIds: ["src:a", "src:a"],
  }), /must not contain duplicates/);
});