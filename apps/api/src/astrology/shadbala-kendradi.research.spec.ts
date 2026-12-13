import assert from "node:assert/strict";
import test from "node:test";
import { calculateKendradiBalaResearch } from "./shadbala-kendradi.research";

test("assigns 60, 30 and 15 Virupas to Kendra, Panaphara and Apoklima houses", () => {
  for (const houseNumber of [1, 4, 7, 10]) {
    const result = calculateKendradiBalaResearch({ houseNumber, conventionId: "test-v1", sourceReferenceIds: ["bphs-ch27"] });
    assert.equal(result.houseGroup, "kendra");
    assert.equal(result.virupas, 60);
  }
  for (const houseNumber of [2, 5, 8, 11]) {
    const result = calculateKendradiBalaResearch({ houseNumber, conventionId: "test-v1", sourceReferenceIds: ["bphs-ch27"] });
    assert.equal(result.houseGroup, "panaphara");
    assert.equal(result.virupas, 30);
  }
  for (const houseNumber of [3, 6, 9, 12]) {
    const result = calculateKendradiBalaResearch({ houseNumber, conventionId: "test-v1", sourceReferenceIds: ["bphs-ch27"] });
    assert.equal(result.houseGroup, "apoklima");
    assert.equal(result.virupas, 15);
  }
});

test("requires a versioned convention and valid house number", () => {
  assert.throws(() => calculateKendradiBalaResearch({ houseNumber: 0, conventionId: "test-v1", sourceReferenceIds: [] }), /houseNumber/);
  assert.throws(() => calculateKendradiBalaResearch({ houseNumber: 13, conventionId: "test-v1", sourceReferenceIds: [] }), /houseNumber/);
  assert.throws(() => calculateKendradiBalaResearch({ houseNumber: 1, conventionId: " ", sourceReferenceIds: [] }), /conventionId/);
  assert.throws(() => calculateKendradiBalaResearch({ houseNumber: 1, conventionId: "test-v1", sourceReferenceIds: [" "] }), /sourceReferenceIds/);
});
