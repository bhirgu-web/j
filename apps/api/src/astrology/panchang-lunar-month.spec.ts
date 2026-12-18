import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyLunarMonth } from "./panchang-lunar-month";

const start = "2026-01-18T19:00:00.000Z";
const end = "2026-02-17T12:00:00.000Z";

test("classifies a lunation with one solar ingress as regular", () => {
  const result = classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarIngresses: [{ utcInstant: "2026-02-13T10:00:00.000Z", rashiIndex: 10 }],
  }, "amanta");
  assert.equal(result.kind, "regular");
  assert.equal(result.nominalRashiIndex, 10);
  assert.equal(result.releaseStatus, "research_only");
});

test("classifies no solar ingress as Adhika for both month conventions", () => {
  const input = { newMoonStartUtc: start, nextNewMoonUtc: end, solarIngresses: [] };
  assert.equal(classifyLunarMonth(input, "amanta").kind, "adhika");
  const purnimanta = classifyLunarMonth({
    ...input,
    purnimaStartUtc: "2026-02-01T22:00:00.000Z",
    nextPurnimaUtc: "2026-03-03T11:00:00.000Z",
  }, "purnimanta");
  assert.equal(purnimanta.kind, "adhika");
  assert.ok(purnimanta.purnimantaInterval);
});

test("classifies multiple ingresses as Kshaya without guessing the skipped month", () => {
  const result = classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarIngresses: [
      { utcInstant: "2026-01-25T00:00:00.000Z", rashiIndex: 10 },
      { utcInstant: "2026-02-14T00:00:00.000Z", rashiIndex: 11 },
    ],
  }, "amanta");
  assert.equal(result.kind, "kshaya");
  assert.equal(result.nominalRashiIndex, null);
});

test("rejects ingress outside the half-open lunation interval", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarIngresses: [{ utcInstant: end, rashiIndex: 0 }],
  }, "amanta"), /half-open/);
});

test("requires explicit full-moon boundaries for Purnimanta", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start, nextNewMoonUtc: end, solarIngresses: [],
  }, "purnimanta"), /full-moon/);
});

test("rejects invalid rashi indices and duplicate ingress events", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start, nextNewMoonUtc: end,
    solarIngresses: [{ utcInstant: "2026-02-01T00:00:00.000Z", rashiIndex: 12 }],
  }, "amanta"), /rashiIndex/);
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start, nextNewMoonUtc: end,
    solarIngresses: [
      { utcInstant: "2026-02-01T00:00:00.000Z", rashiIndex: 10 },
      { utcInstant: "2026-02-01T00:00:00.000Z", rashiIndex: 11 },
    ],
  }, "amanta"), /unique/);
});


test("Purnimanta uses the corresponding Amanta classification and explicit full-moon span", () => {
  const amanta = classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarIngresses: [{ utcInstant: "2026-02-13T10:00:00.000Z", rashiIndex: 10 }],
  }, "amanta");
  const purnimanta = classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarIngresses: [{ utcInstant: "2026-02-13T10:00:00.000Z", rashiIndex: 10 }],
    purnimaStartUtc: "2026-01-03T10:00:00.000Z",
    nextPurnimaUtc: "2026-02-02T10:00:00.000Z",
  }, "purnimanta");
  assert.equal(purnimanta.kind, amanta.kind);
  assert.equal(purnimanta.nominalRashiIndex, amanta.nominalRashiIndex);
  assert.equal(purnimanta.convention, "purnimanta");
  assert.ok(purnimanta.purnimantaInterval);
});

test("rejects solar ingresses that skip or reverse zodiac order", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarIngresses: [
      { utcInstant: "2026-01-25T00:00:00.000Z", rashiIndex: 10 },
      { utcInstant: "2026-02-14T00:00:00.000Z", rashiIndex: 0 },
    ],
  }, "amanta"), /consecutive rashis/);
});
