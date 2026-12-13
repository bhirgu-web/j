import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  calculatePakshaBalaResearch,
  toKalaBalaPakshaComponent,
  type PakshaBalaConvention,
} from "./shadbala-paksha.research";

const convention: PakshaBalaConvention = {
  conventionId: "fixture-paksha-v1",
  sourceReferenceIds: ["fixture:paksha"],
  scores: {
    shukla: { sun: 10, moon: 20, mars: 30, mercury: 40, jupiter: 50, venus: 60, saturn: 70 },
    krishna: { sun: 70, moon: 60, mars: 50, mercury: 40, jupiter: 30, venus: 20, saturn: 10 },
  },
};

test("selects the planet score for the supplied Shukla or Krishna phase", () => {
  const shukla = calculatePakshaBalaResearch({ planet: "moon", paksha: "shukla", convention });
  const krishna = calculatePakshaBalaResearch({ planet: "moon", paksha: "krishna", convention });
  assert.equal(shukla.virupas, 20);
  assert.equal(krishna.virupas, 60);
  assert.equal(shukla.releaseStatus, "research_only");
  assert.deepEqual(shukla.sourceReferenceIds, ["fixture:paksha"]);
  const adapted = toKalaBalaPakshaComponent(shukla);
  assert.equal(adapted.component, "paksha");
  assert.equal(adapted.virupas, 20);
  assert.equal(adapted.algorithmId, shukla.algorithm);
});

test("rejects unsupported planets, phases, missing rows and negative scores", () => {
  assert.throws(() => calculatePakshaBalaResearch({
    planet: "rahu" as any, paksha: "shukla", convention,
  }), /supported classical Shadbala planet/);
  assert.throws(() => calculatePakshaBalaResearch({
    planet: "sun", paksha: "amavasya" as any, convention,
  }), /shukla or krishna/);
  assert.throws(() => calculatePakshaBalaResearch({
    planet: "sun", paksha: "shukla",
    convention: { ...convention, scores: { ...convention.scores, krishna: undefined as any } },
  }), /complete Shukla\/Krishna/);
  assert.throws(() => calculatePakshaBalaResearch({
    planet: "sun", paksha: "shukla",
    convention: { ...convention, scores: { ...convention.scores, shukla: { ...convention.scores.shukla, moon: -1 } } },
  }), /finite and non-negative/);
  assert.throws(() => calculatePakshaBalaResearch({
    planet: "sun", paksha: "shukla",
    convention: { ...convention, conventionId: " " },
  }), /conventionId/);
  assert.throws(() => toKalaBalaPakshaComponent(null as any), /valid research-only Paksha/);
});

test("preserves missing source references as an explicit warning", () => {
  const result = calculatePakshaBalaResearch({
    planet: "jupiter", paksha: "krishna",
    convention: { ...convention, sourceReferenceIds: [] },
  });
  assert.ok(result.warnings.some((warning: string) => warning.includes("No source reference")));
  assert.deepEqual(toKalaBalaPakshaComponent(result).sourceReferenceIds, []);
});
