import assert from "node:assert/strict";
import test from "node:test";
import { calculateDrikBalaResearch, toShadbalaDrikComponentValue } from "./shadbala-drik.research";

test("adds quarter benefic, subtracts quarter malefic and adds full Mercury/Jupiter aspect", () => {
  const result = calculateDrikBalaResearch({
    targetPlanet: "saturn",
    conventionId: "bphs-drishthi-v1",
    receivedAspects: [
      { aspectingPlanet: "venus", sphutaDrishtiVirupas: 40, nature: "benefic" },
      { aspectingPlanet: "mars", sphutaDrishtiVirupas: 20, nature: "malefic" },
      { aspectingPlanet: "jupiter", sphutaDrishtiVirupas: 30, nature: "mercury_jupiter_full" },
    ],
  });
  assert.equal(result.virupas, 35);
  assert.equal(result.component, "drik");
  assert.equal(result.releaseStatus, "research_only");
});

test("allows negative Drik Bala when malefic weighted aspects dominate", () => {
  const result = calculateDrikBalaResearch({
    targetPlanet: "moon",
    conventionId: "test-v1",
    receivedAspects: [
      { aspectingPlanet: "mars", sphutaDrishtiVirupas: 60, nature: "malefic" },
      { aspectingPlanet: "saturn", sphutaDrishtiVirupas: 40, nature: "malefic" },
      { aspectingPlanet: "venus", sphutaDrishtiVirupas: 20, nature: "benefic" },
    ],
  });
  assert.equal(result.virupas, -20);
});

test("validates planets, aspect values and full-weight classification", () => {
  assert.throws(() => calculateDrikBalaResearch({
    targetPlanet: "sun",
    conventionId: "test-v1",
    receivedAspects: [{ aspectingPlanet: "sun", sphutaDrishtiVirupas: 20, nature: "benefic" }],
  }), /self-aspect/);
  assert.throws(() => calculateDrikBalaResearch({
    targetPlanet: "sun",
    conventionId: "test-v1",
    receivedAspects: [{ aspectingPlanet: "mars", sphutaDrishtiVirupas: 61, nature: "malefic" }],
  }), /between 0 and 60/);
  assert.throws(() => calculateDrikBalaResearch({
    targetPlanet: "sun",
    conventionId: "test-v1",
    receivedAspects: [{ aspectingPlanet: "venus", sphutaDrishtiVirupas: 20, nature: "mercury_jupiter_full" }],
  }), /reserved/);
});


test("adapts negative Drik Bala into the Shadbala component contract", () => {
  const result = calculateDrikBalaResearch({
    targetPlanet: "saturn",
    conventionId: "fixture-drik-v1",
    receivedAspects: [{ aspectingPlanet: "mars", sphutaDrishtiVirupas: 20, nature: "malefic", sourceReferenceIds: ["fixture:drik"] }],
  });
  const adapted = toShadbalaDrikComponentValue(result);
  assert.equal(result.virupas, -5);
  assert.equal(adapted.virupas, -5);
  assert.equal(adapted.algorithmId, result.algorithm);
  assert.deepEqual(adapted.sourceReferenceIds, ["fixture:drik"]);
  assert.throws(() => toShadbalaDrikComponentValue(null as any), /valid research-only Drik Bala/);
});

test("rejects duplicate aspect source IDs and non-finite aggregate totals", () => {
  assert.throws(() => calculateDrikBalaResearch({
    targetPlanet: "saturn", conventionId: "fixture-v1",
    receivedAspects: [{
      aspectingPlanet: "venus", sphutaDrishtiVirupas: 20, nature: "benefic",
      sourceReferenceIds: ["src:a", "src:a"],
    }],
  }), /must not contain duplicates/);
  assert.throws(() => calculateDrikBalaResearch({
    targetPlanet: "saturn", conventionId: "fixture-v1",
    receivedAspects: [
      { aspectingPlanet: "venus", sphutaDrishtiVirupas: Number.MAX_VALUE, nature: "benefic" },
      { aspectingPlanet: "mars", sphutaDrishtiVirupas: Number.MAX_VALUE, nature: "benefic" },
      { aspectingPlanet: "mercury", sphutaDrishtiVirupas: Number.MAX_VALUE, nature: "mercury_jupiter_full" },
    ],
  }), /must remain finite/);
});