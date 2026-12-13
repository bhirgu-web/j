import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveSamvatsaraResearch, type SamvatsaraConvention } from "./panchang-samvatsara.research";

const convention: SamvatsaraConvention = {
  conventionId: "fixture-60-year-cycle-v1",
  sourceReferenceIds: ["fixture:samvatsara-sequence"],
  yearIndexBasis: "Test fixture supplies the index; no calendar-year conversion is asserted.",
  names: [
  {
    "index": 1,
    "nameEn": "Fixture 1",
    "nameHi": "परीक्षण 1"
  },
  {
    "index": 2,
    "nameEn": "Fixture 2",
    "nameHi": "परीक्षण 2"
  },
  {
    "index": 3,
    "nameEn": "Fixture 3",
    "nameHi": "परीक्षण 3"
  },
  {
    "index": 4,
    "nameEn": "Fixture 4",
    "nameHi": "परीक्षण 4"
  },
  {
    "index": 5,
    "nameEn": "Fixture 5",
    "nameHi": "परीक्षण 5"
  },
  {
    "index": 6,
    "nameEn": "Fixture 6",
    "nameHi": "परीक्षण 6"
  },
  {
    "index": 7,
    "nameEn": "Fixture 7",
    "nameHi": "परीक्षण 7"
  },
  {
    "index": 8,
    "nameEn": "Fixture 8",
    "nameHi": "परीक्षण 8"
  },
  {
    "index": 9,
    "nameEn": "Fixture 9",
    "nameHi": "परीक्षण 9"
  },
  {
    "index": 10,
    "nameEn": "Fixture 10",
    "nameHi": "परीक्षण 10"
  },
  {
    "index": 11,
    "nameEn": "Fixture 11",
    "nameHi": "परीक्षण 11"
  },
  {
    "index": 12,
    "nameEn": "Fixture 12",
    "nameHi": "परीक्षण 12"
  },
  {
    "index": 13,
    "nameEn": "Fixture 13",
    "nameHi": "परीक्षण 13"
  },
  {
    "index": 14,
    "nameEn": "Fixture 14",
    "nameHi": "परीक्षण 14"
  },
  {
    "index": 15,
    "nameEn": "Fixture 15",
    "nameHi": "परीक्षण 15"
  },
  {
    "index": 16,
    "nameEn": "Fixture 16",
    "nameHi": "परीक्षण 16"
  },
  {
    "index": 17,
    "nameEn": "Fixture 17",
    "nameHi": "परीक्षण 17"
  },
  {
    "index": 18,
    "nameEn": "Fixture 18",
    "nameHi": "परीक्षण 18"
  },
  {
    "index": 19,
    "nameEn": "Fixture 19",
    "nameHi": "परीक्षण 19"
  },
  {
    "index": 20,
    "nameEn": "Fixture 20",
    "nameHi": "परीक्षण 20"
  },
  {
    "index": 21,
    "nameEn": "Fixture 21",
    "nameHi": "परीक्षण 21"
  },
  {
    "index": 22,
    "nameEn": "Fixture 22",
    "nameHi": "परीक्षण 22"
  },
  {
    "index": 23,
    "nameEn": "Fixture 23",
    "nameHi": "परीक्षण 23"
  },
  {
    "index": 24,
    "nameEn": "Fixture 24",
    "nameHi": "परीक्षण 24"
  },
  {
    "index": 25,
    "nameEn": "Fixture 25",
    "nameHi": "परीक्षण 25"
  },
  {
    "index": 26,
    "nameEn": "Fixture 26",
    "nameHi": "परीक्षण 26"
  },
  {
    "index": 27,
    "nameEn": "Fixture 27",
    "nameHi": "परीक्षण 27"
  },
  {
    "index": 28,
    "nameEn": "Fixture 28",
    "nameHi": "परीक्षण 28"
  },
  {
    "index": 29,
    "nameEn": "Fixture 29",
    "nameHi": "परीक्षण 29"
  },
  {
    "index": 30,
    "nameEn": "Fixture 30",
    "nameHi": "परीक्षण 30"
  },
  {
    "index": 31,
    "nameEn": "Fixture 31",
    "nameHi": "परीक्षण 31"
  },
  {
    "index": 32,
    "nameEn": "Fixture 32",
    "nameHi": "परीक्षण 32"
  },
  {
    "index": 33,
    "nameEn": "Fixture 33",
    "nameHi": "परीक्षण 33"
  },
  {
    "index": 34,
    "nameEn": "Fixture 34",
    "nameHi": "परीक्षण 34"
  },
  {
    "index": 35,
    "nameEn": "Fixture 35",
    "nameHi": "परीक्षण 35"
  },
  {
    "index": 36,
    "nameEn": "Fixture 36",
    "nameHi": "परीक्षण 36"
  },
  {
    "index": 37,
    "nameEn": "Fixture 37",
    "nameHi": "परीक्षण 37"
  },
  {
    "index": 38,
    "nameEn": "Fixture 38",
    "nameHi": "परीक्षण 38"
  },
  {
    "index": 39,
    "nameEn": "Fixture 39",
    "nameHi": "परीक्षण 39"
  },
  {
    "index": 40,
    "nameEn": "Fixture 40",
    "nameHi": "परीक्षण 40"
  },
  {
    "index": 41,
    "nameEn": "Fixture 41",
    "nameHi": "परीक्षण 41"
  },
  {
    "index": 42,
    "nameEn": "Fixture 42",
    "nameHi": "परीक्षण 42"
  },
  {
    "index": 43,
    "nameEn": "Fixture 43",
    "nameHi": "परीक्षण 43"
  },
  {
    "index": 44,
    "nameEn": "Fixture 44",
    "nameHi": "परीक्षण 44"
  },
  {
    "index": 45,
    "nameEn": "Fixture 45",
    "nameHi": "परीक्षण 45"
  },
  {
    "index": 46,
    "nameEn": "Fixture 46",
    "nameHi": "परीक्षण 46"
  },
  {
    "index": 47,
    "nameEn": "Fixture 47",
    "nameHi": "परीक्षण 47"
  },
  {
    "index": 48,
    "nameEn": "Fixture 48",
    "nameHi": "परीक्षण 48"
  },
  {
    "index": 49,
    "nameEn": "Fixture 49",
    "nameHi": "परीक्षण 49"
  },
  {
    "index": 50,
    "nameEn": "Fixture 50",
    "nameHi": "परीक्षण 50"
  },
  {
    "index": 51,
    "nameEn": "Fixture 51",
    "nameHi": "परीक्षण 51"
  },
  {
    "index": 52,
    "nameEn": "Fixture 52",
    "nameHi": "परीक्षण 52"
  },
  {
    "index": 53,
    "nameEn": "Fixture 53",
    "nameHi": "परीक्षण 53"
  },
  {
    "index": 54,
    "nameEn": "Fixture 54",
    "nameHi": "परीक्षण 54"
  },
  {
    "index": 55,
    "nameEn": "Fixture 55",
    "nameHi": "परीक्षण 55"
  },
  {
    "index": 56,
    "nameEn": "Fixture 56",
    "nameHi": "परीक्षण 56"
  },
  {
    "index": 57,
    "nameEn": "Fixture 57",
    "nameHi": "परीक्षण 57"
  },
  {
    "index": 58,
    "nameEn": "Fixture 58",
    "nameHi": "परीक्षण 58"
  },
  {
    "index": 59,
    "nameEn": "Fixture 59",
    "nameHi": "परीक्षण 59"
  },
  {
    "index": 60,
    "nameEn": "Fixture 60",
    "nameHi": "परीक्षण 60"
  }
],
};

test("resolves a supplied 60-year cycle index using its convention profile", () => {
  const result = resolveSamvatsaraResearch({ cycleYearIndex: 5, convention });
  assert.equal(result.cycleYearIndex, 5);
  assert.equal(result.nameEn, "Fixture 5");
  assert.equal(result.nameHi, "परीक्षण 5");
  assert.deepEqual(result.sourceReferenceIds, ["fixture:samvatsara-sequence"]);
  assert.equal(result.releaseStatus, "research_only");
});

test("rejects cycle indices outside 1 through 60", () => {
  for (const cycleYearIndex of [0, 61, 1.5, Number.NaN]) {
    assert.throws(() => resolveSamvatsaraResearch({ cycleYearIndex, convention }), /1 through 60/);
  }
});

test("requires all 60 unique source-configured names", () => {
  assert.throws(() => resolveSamvatsaraResearch({
    cycleYearIndex: 1,
    convention: { ...convention, names: convention.names.slice(0, 59) },
  }), /exactly 60 names/);
  const duplicate = convention.names.map((item, index) => index === 59 ? { ...item, index: 1 } : item);
  assert.throws(() => resolveSamvatsaraResearch({
    cycleYearIndex: 1,
    convention: { ...convention, names: duplicate },
  }), /unique index/);
});

test("requires source references and explicit year-index basis", () => {
  assert.throws(() => resolveSamvatsaraResearch({
    cycleYearIndex: 1,
    convention: { ...convention, sourceReferenceIds: [] },
  }), /source reference IDs/);
  assert.throws(() => resolveSamvatsaraResearch({
    cycleYearIndex: 1,
    convention: { ...convention, yearIndexBasis: " " },
  }), /yearIndexBasis/);
});

test("does not infer the Samvatsara index from a Gregorian year", () => {
  const result = resolveSamvatsaraResearch({ cycleYearIndex: 60, convention });
  assert.equal(result.cycleYearIndex, 60);
  assert.ok(result.limitations.some((item) => item.includes("No Gregorian-year shortcut")));
});


test("rejects duplicate Samvatsara source provenance IDs", () => {
  assert.throws(() => resolveSamvatsaraResearch({
    cycleYearIndex: 1,
    convention: { ...convention, sourceReferenceIds: ["source:samvatsara", "source:samvatsara"] },
  }), /source reference IDs must be unique/);
});
