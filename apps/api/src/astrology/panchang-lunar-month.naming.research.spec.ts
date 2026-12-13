import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolvePanchangLunarMonthNamingResearch, type LunarMonthNamingConvention } from "./panchang-lunar-month.naming.research";

const convention: LunarMonthNamingConvention = {
  conventionId: "fixture-lunar-month-names-v1",
  sourceReferenceIds: ["fixture:lunar-month-mapping"],
  namingBasis: "Fixture mapping only; not an asserted traditional month table.",
  namesByFullMoonSolarSign: [
  {
    "solarSignIndex": 0,
    "nameEn": "Month 1",
    "nameHi": "मास 1"
  },
  {
    "solarSignIndex": 1,
    "nameEn": "Month 2",
    "nameHi": "मास 2"
  },
  {
    "solarSignIndex": 2,
    "nameEn": "Month 3",
    "nameHi": "मास 3"
  },
  {
    "solarSignIndex": 3,
    "nameEn": "Month 4",
    "nameHi": "मास 4"
  },
  {
    "solarSignIndex": 4,
    "nameEn": "Month 5",
    "nameHi": "मास 5"
  },
  {
    "solarSignIndex": 5,
    "nameEn": "Month 6",
    "nameHi": "मास 6"
  },
  {
    "solarSignIndex": 6,
    "nameEn": "Month 7",
    "nameHi": "मास 7"
  },
  {
    "solarSignIndex": 7,
    "nameEn": "Month 8",
    "nameHi": "मास 8"
  },
  {
    "solarSignIndex": 8,
    "nameEn": "Month 9",
    "nameHi": "मास 9"
  },
  {
    "solarSignIndex": 9,
    "nameEn": "Month 10",
    "nameHi": "मास 10"
  },
  {
    "solarSignIndex": 10,
    "nameEn": "Month 11",
    "nameHi": "मास 11"
  },
  {
    "solarSignIndex": 11,
    "nameEn": "Month 12",
    "nameHi": "मास 12"
  }
],
};

test("resolves month names from the supplied full-moon solar sign", () => {
  const result = resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta",
    fullMoonSolarSignIndex: 0,
    solarIngressCount: 1,
    solarIngressSignIndices: [1],
    convention,
  });
  assert.equal(result.monthNameEn, "Month 1");
  assert.equal(result.monthNameHi, "मास 1");
  assert.equal(result.intercalationStatus, "regular_candidate");
  assert.equal(result.releaseStatus, "research_only");
});

test("keeps Amanta and Purnimanta as explicit, separate profile selections", () => {
  const amanta = resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta", fullMoonSolarSignIndex: 3, solarIngressCount: 1,
    solarIngressSignIndices: [4], convention,
  });
  const purnimanta = resolvePanchangLunarMonthNamingResearch({
    monthSystem: "purnimanta", fullMoonSolarSignIndex: 3, solarIngressCount: 1,
    solarIngressSignIndices: [4], convention,
  });
  assert.equal(amanta.monthSystem, "amanta");
  assert.equal(purnimanta.monthSystem, "purnimanta");
  assert.equal(amanta.monthNameEn, purnimanta.monthNameEn);
});

test("classifies zero and two ingress cases only as candidates", () => {
  const adhika = resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta", fullMoonSolarSignIndex: 5, solarIngressCount: 0,
    solarIngressSignIndices: [], convention,
  });
  const kshaya = resolvePanchangLunarMonthNamingResearch({
    monthSystem: "purnimanta", fullMoonSolarSignIndex: 5, solarIngressCount: 2,
    solarIngressSignIndices: [6, 7], convention,
  });
  assert.equal(adhika.intercalationStatus, "adhika_candidate");
  assert.equal(kshaya.intercalationStatus, "kshaya_candidate");
  assert.ok(kshaya.limitations.some((item) => item.includes("exact skipped/inserted month")));
});

test("rejects missing or malformed month mapping and ingress data", () => {
  assert.throws(() => resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta", fullMoonSolarSignIndex: 12, solarIngressCount: 0,
    solarIngressSignIndices: [], convention,
  }), /0 through 11/);
  assert.throws(() => resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta", fullMoonSolarSignIndex: 1, solarIngressCount: 2,
    solarIngressSignIndices: [2], convention,
  }), /match the ingress count/);
  assert.throws(() => resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta", fullMoonSolarSignIndex: 1, solarIngressCount: 1,
    solarIngressSignIndices: [2],
    convention: { ...convention, namesByFullMoonSolarSign: convention.namesByFullMoonSolarSign.slice(0, 11) },
  }), /exactly 12/);
});

test("requires provenance and never silently applies a default month convention", () => {
  assert.throws(() => resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta", fullMoonSolarSignIndex: 1, solarIngressCount: 1,
    solarIngressSignIndices: [2],
    convention: { ...convention, sourceReferenceIds: [] },
  }), /source reference IDs/);
  assert.throws(() => resolvePanchangLunarMonthNamingResearch({
    monthSystem: "solar" as any, fullMoonSolarSignIndex: 1, solarIngressCount: 1,
    solarIngressSignIndices: [2], convention,
  }), /amanta or purnimanta/);
});


test("rejects duplicate lunar-month source provenance IDs", () => {
  assert.throws(() => resolvePanchangLunarMonthNamingResearch({
    monthSystem: "amanta",
    fullMoonSolarSignIndex: 0,
    solarIngressCount: 1,
    solarIngressSignIndices: [1],
    convention: { ...convention, sourceReferenceIds: ["source:lunar-month", "source:lunar-month"] },
  }), /source reference IDs must be unique/);
});
