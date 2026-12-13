import assert from "node:assert/strict";
import test from "node:test";
import { aggregateShadbalaResearch } from "./shadbala-aggregation.research";
import { aggregateSthanaBalaResearch, STHANA_BALA_SUBCOMPONENTS, toShadbalaSthanaComponentValue } from "./shadbala-sthana-aggregation.research";
import { calculateDigBalaResearch, toShadbalaDigComponentValue } from "./shadbala-dig.research";
import { aggregateKalaBalaResearch, KALA_BALA_COMPONENTS, toShadbalaKalaComponentValue } from "./kala-bala.research";
import { calculateCheshtaKendraBalaResearch, toShadbalaCheshtaComponentValue } from "./shadbala-cheshta-kendra.research";
import { calculateNaisargikaBalaResearch, toShadbalaNaisargikaComponentValue } from "./shadbala-naisargika.research";
import { calculateDrikBalaResearch, toShadbalaDrikComponentValue } from "./shadbala-drik.research";

test("composes six independently adapted research components into Shadbala", () => {
  const sthana = aggregateSthanaBalaResearch({
    planet: "mars",
    subcomponents: Object.fromEntries(STHANA_BALA_SUBCOMPONENTS.map((name, index) => [name, {
      virupas: (index + 1) * 2,
      algorithmId: name + "-fixture-v1",
      sourceReferenceIds: ["fixture:" + name],
    }])) as any,
  });
  const kala = aggregateKalaBalaResearch(KALA_BALA_COMPONENTS.map((name, index) => ({
    component: name,
    virupas: index + 1,
    algorithmId: name + "-fixture-v1",
    conventionId: name + "-convention-fixture-v1",
    sourceReferenceIds: ["fixture:kala:" + name],
  })));
  const dig = calculateDigBalaResearch({
    planet: "mars", planetLongitudeDegrees: 0,
    strongestPointLongitudeDegrees: 0, weakestPointLongitudeDegrees: 180,
    sourceReferenceIds: ["fixture:dig"],
  });
  const cheshta = calculateCheshtaKendraBalaResearch({
    planet: "mars", cheshtaKendraDegrees: 90,
    conventionId: "fixture-cheshta-v1", sourceReferenceIds: ["fixture:cheshta"],
  });
  const naisargika = calculateNaisargikaBalaResearch("mars");
  const drik = calculateDrikBalaResearch({
    targetPlanet: "mars", conventionId: "fixture-drik-v1",
    receivedAspects: [{
      aspectingPlanet: "venus", sphutaDrishtiVirupas: 20,
      nature: "benefic", sourceReferenceIds: ["fixture:drik"],
    }],
  });

  const result = aggregateShadbalaResearch({
    planet: "mars",
    components: {
      sthana: toShadbalaSthanaComponentValue(sthana),
      dig: toShadbalaDigComponentValue(dig),
      kala: toShadbalaKalaComponentValue(kala),
      cheshta: toShadbalaCheshtaComponentValue(cheshta),
      naisargika: toShadbalaNaisargikaComponentValue(naisargika),
      drik: toShadbalaDrikComponentValue(drik),
    },
  });

  assert.equal(result.releaseStatus, "research_only");
  assert.deepEqual(Object.keys(result.components).sort(), [
    "cheshta", "dig", "drik", "kala", "naisargika", "sthana",
  ]);
  assert.equal(result.components.sthana.virupas, 30);
  assert.equal(result.components.dig.virupas, 60);
  assert.equal(result.components.kala.virupas, 36);
  assert.equal(result.components.cheshta.virupas, 30);
  assert.ok(result.components.naisargika.virupas > 0);
  assert.equal(result.components.drik.virupas, 5);
  assert.ok(result.totalVirupas > 0);
  assert.equal(result.totalRupas, Number((result.totalVirupas / 60).toFixed(6)));
  assert.deepEqual(result.missingSourceReferenceIds, ["naisargika"]);
  assert.ok(result.warnings.some((warning) => warning.includes("No source reference is attached to the Naisargika Bala")));
});
