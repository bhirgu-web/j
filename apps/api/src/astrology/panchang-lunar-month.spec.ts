import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyLunarMonth } from "./panchang-lunar-month";

const start = "2026-01-18T19:00:00.000Z";
const end = "2026-02-17T12:00:00.000Z";

test("classifies a lunation with one solar ingress as regular", () => {
  const result = classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 9,
    solarIngresses: [{ utcInstant: "2026-02-13T10:00:00.000Z", rashiIndex: 10 }],
  }, "amanta");
  assert.equal(result.kind, "regular");
  assert.equal(result.monthNameRashiIndex, 9);
  assert.equal(result.releaseStatus, "research_only");
});

test("classifies no solar ingress as Adhika for both month conventions", () => {
  const input = { newMoonStartUtc: start, nextNewMoonUtc: end, solarRashiAtNewMoon: 9, solarIngresses: [] };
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
    solarRashiAtNewMoon: 9,
    solarIngresses: [
      { utcInstant: "2026-01-25T00:00:00.000Z", rashiIndex: 10 },
      { utcInstant: "2026-02-14T00:00:00.000Z", rashiIndex: 11 },
    ],
  }, "amanta");
  assert.equal(result.kind, "kshaya");
  assert.equal(result.monthNameRashiIndex, 9);
});


test("rejects an invalid solar rashi at the initial new moon", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 12,
    solarIngresses: [],
  }, "amanta"), /solarRashiAtNewMoon/);
});

test("rejects ingress outside the half-open lunation interval", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 9,
    solarIngresses: [{ utcInstant: end, rashiIndex: 0 }],
  }, "amanta"), /half-open/);
});

test("requires explicit full-moon boundaries for Purnimanta", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start, nextNewMoonUtc: end, solarRashiAtNewMoon: 9, solarIngresses: [],
  }, "purnimanta"), /full-moon/);
});

test("rejects invalid rashi indices and duplicate ingress events", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start, nextNewMoonUtc: end, solarRashiAtNewMoon: 9,
    solarIngresses: [{ utcInstant: "2026-02-01T00:00:00.000Z", rashiIndex: 12 }],
  }, "amanta"), /rashiIndex/);
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start, nextNewMoonUtc: end, solarRashiAtNewMoon: 9,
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
    solarRashiAtNewMoon: 9,
    solarIngresses: [{ utcInstant: "2026-02-13T10:00:00.000Z", rashiIndex: 10 }],
  }, "amanta");
  const purnimanta = classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 9,
    solarIngresses: [{ utcInstant: "2026-02-13T10:00:00.000Z", rashiIndex: 10 }],
    purnimaStartUtc: "2026-01-03T10:00:00.000Z",
    nextPurnimaUtc: "2026-02-02T10:00:00.000Z",
  }, "purnimanta");
  assert.equal(purnimanta.kind, amanta.kind);
  assert.equal(purnimanta.monthNameRashiIndex, amanta.monthNameRashiIndex);
  assert.equal(purnimanta.convention, "purnimanta");
  assert.ok(purnimanta.purnimantaInterval);
});

test("rejects solar ingresses that skip or reverse zodiac order", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 9,
    solarIngresses: [
      { utcInstant: "2026-01-25T00:00:00.000Z", rashiIndex: 10 },
      { utcInstant: "2026-02-14T00:00:00.000Z", rashiIndex: 0 },
    ],
  }, "amanta"), /consecutive rashis/);
});


test("matches the IMD 2026 Rajasthan/NW India Jyaishtha Adhika lunation at minute precision", () => {
  // IMD PAC May 2026 star chart: Amavasya ends at 25:31 on 16 May
  // (17 May 01:31 IST = 16 May 20:01 UTC). This is the conjunction
  // boundary at the end of Amavasya, published to the nearest minute.
  // IMD PAC June 2026 star chart: Amavasya ends at 08:24 on 15 June
  // (02:54 UTC). Sun enters Nirayana Mithuna at 12:53 IST (07:23 UTC),
  // after this new-moon boundary. The previous Nirayana Vrisha ingress
  // is 15 May 06:22 IST (00:52 UTC), before the first new moon.
  // Thus the [new moon, next new moon) lunation contains zero ingresses.
  // This is a date/minute-resolution calendar regression, not a sub-minute
  // ephemeris certification; source convention is IMD PAC 2026–27.
  const result = classifyLunarMonth({
    newMoonStartUtc: "2026-05-16T20:01:00.000Z",
    nextNewMoonUtc: "2026-06-15T02:54:00.000Z",
    solarRashiAtNewMoon: 1, // Nirayana Vrisha at the initial new moon.
    solarIngresses: [],
  }, "amanta");
  assert.equal(result.kind, "adhika");
  assert.equal(result.solarIngressCount, 0);
  assert.equal(result.monthNameRashiIndex, 1);
  assert.equal(result.releaseStatus, "research_only");
});


test("matches the IMD 2026 Rajasthan/NW India Jyaishtha Nija lunation at minute precision", () => {
  // IMD PAC June 2026 star chart: Amavasya ends at 08:24 IST on 15 June
  // (02:54 UTC). The Sun enters Nirayana Mithuna at 12:53 IST that day
  // (07:23 UTC), inside this lunation. IMD PAC July 2026 star chart:
  // Amavasya is shown ending at 15:14 on 14 July (09:44 UTC), before
  // the next Nirayana Karkata ingress on 16 July at 23:39 IST.
  // Therefore this [new moon, next new moon) interval contains exactly
  // one ingress, Mithuna (rashi index 2), and is the Jyaishtha Nija
  // counterpart to the preceding Jyaishtha Adhika lunation.
  // IMD times are minute-resolution calendar references, not sub-minute
  // ephemeris certification. The profile is specifically the IMD
  // Rajasthan/NW India Gauna Mana regional calendar.
  const result = classifyLunarMonth({
    newMoonStartUtc: "2026-06-15T02:54:00.000Z",
    nextNewMoonUtc: "2026-07-14T09:44:00.000Z",
    solarRashiAtNewMoon: 1, // Still Nirayana Vrisha at the new-moon instant.
    solarIngresses: [
      { utcInstant: "2026-06-15T07:23:00.000Z", rashiIndex: 2 },
    ],
  }, "amanta");
  assert.equal(result.kind, "regular");
  assert.equal(result.solarIngressCount, 1);
  assert.equal(result.monthNameRashiIndex, 1);
  assert.equal(result.releaseStatus, "research_only");
});


test("keeps the IMD Jyaishtha Adhika and Nija pair on the same month-name sign", () => {
  const adhika = classifyLunarMonth({
    newMoonStartUtc: "2026-05-16T20:01:00.000Z",
    nextNewMoonUtc: "2026-06-15T02:54:00.000Z",
    solarRashiAtNewMoon: 1,
    solarIngresses: [],
  }, "amanta");
  const nija = classifyLunarMonth({
    newMoonStartUtc: "2026-06-15T02:54:00.000Z",
    nextNewMoonUtc: "2026-07-14T09:44:00.000Z",
    solarRashiAtNewMoon: 1,
    solarIngresses: [
      { utcInstant: "2026-06-15T07:23:00.000Z", rashiIndex: 2 },
    ],
  }, "amanta");

  assert.equal(adhika.kind, "adhika");
  assert.equal(nija.kind, "regular");
  assert.equal(adhika.monthNameRashiIndex, 1);
  assert.equal(nija.monthNameRashiIndex, 1);
  assert.equal(adhika.nextNewMoonUtc, nija.newMoonStartUtc);
});


test("rejects a first ingress inconsistent with the initial new-moon solar rashi", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 9,
    solarIngresses: [
      { utcInstant: "2026-02-13T10:00:00.000Z", rashiIndex: 11 },
    ],
  }, "amanta"), /first solar ingress/);
});

test("accepts a solar ingress exactly at new moon when its entered sign matches the boundary sign", () => {
  const result = classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 10,
    solarIngresses: [
      { utcInstant: start, rashiIndex: 10 },
    ],
  }, "amanta");
  assert.equal(result.kind, "regular");
  assert.equal(result.monthNameRashiIndex, 10);
});

test("rejects impossible calendar dates instead of accepting JavaScript date normalization", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: "2026-02-30T00:00:00.000Z",
    nextNewMoonUtc: "2026-03-31T00:00:00.000Z",
    solarRashiAtNewMoon: 0,
    solarIngresses: [],
  }, "amanta"), /valid UTC instant/);
});

test("rejects unordered solar ingress input instead of silently sorting it", () => {
  assert.throws(() => classifyLunarMonth({
    newMoonStartUtc: start,
    nextNewMoonUtc: end,
    solarRashiAtNewMoon: 9,
    solarIngresses: [
      { utcInstant: "2026-02-10T00:00:00.000Z", rashiIndex: 11 },
      { utcInstant: "2026-01-25T00:00:00.000Z", rashiIndex: 10 },
    ],
  }, "amanta"), /unique and enter consecutive rashis/);
});

