import { test } from "node:test";
import assert from "node:assert/strict";
import { validateLunarMonthSequence } from "./panchang-lunar-month-sequence";
import {
  LUNAR_MONTH_1982_1983_RESEARCH_EVENTS,
  LUNAR_MONTH_1982_1983_REGIONAL_LABELS,
} from "./panchang-lunar-month-research-fixtures";

test("keeps the 1982–83 candidate event chain chronological and research-only", () => {
  const events = LUNAR_MONTH_1982_1983_RESEARCH_EVENTS;
  assert.ok(events.length >= 2);
  assert.equal(new Set(events.map((event) => event.id)).size, events.length);

  for (let index = 0; index < events.length; index++) {
    const event = events[index];
    assert.equal(event.researchOnly, true);
    assert.ok(event.source.title.length > 0);
    assert.match(event.source.url, /^https:\/\//);
    assert.ok(event.source.note.length > 0);
    assert.ok(Number.isFinite(Date.parse(event.utcInstant)));
    if (index > 0) {
      assert.ok(
        Date.parse(event.utcInstant) > Date.parse(events[index - 1].utcInstant),
        "research events must be strictly chronological",
      );
    }
    if (event.solarRashiIndex !== undefined) {
      assert.ok(Number.isInteger(event.solarRashiIndex));
      assert.ok(event.solarRashiIndex >= 0 && event.solarRashiIndex <= 11);
    }
    if (event.kind === "solar_ingress") {
      assert.ok(Number.isInteger(event.enteredRashiIndex));
      assert.ok(event.enteredRashiIndex! >= 0 && event.enteredRashiIndex! <= 11);
      assert.equal(event.rootValidationStatus, "not_independently_root_validated");
    }
  }
});

test("keeps regional historical labels separate from astronomical event records", () => {
  const labels = LUNAR_MONTH_1982_1983_REGIONAL_LABELS;
  assert.equal(labels.length, 3);
  assert.ok(labels.every((label) => label.labelOnly === true));
  assert.ok(labels.every((label) => label.profile === "north_west_india"));
  assert.deepEqual(
    labels.map((label) => label.renderedLabel),
    ["Magha (Kshaya)", "Phalguna (Adhika)", "Phalguna (Shuddha)"],
  );
  assert.ok(labels.every((label) => label.source.publishedPrecision === "civil_date_only"));
});

test("research event chain exercises the expected half-open lunation sequence", () => {
  const events = LUNAR_MONTH_1982_1983_RESEARCH_EVENTS;
  const newMoons = events
    .filter((event) => event.kind === "new_moon")
    .map((event) => ({
      utcInstant: event.utcInstant,
      solarRashiIndex: event.solarRashiIndex!,
    }));
  const first = Date.parse(newMoons[0].utcInstant);
  const last = Date.parse(newMoons[newMoons.length - 1].utcInstant);
  const solarIngresses = events
    .filter((event) =>
      event.kind === "solar_ingress" &&
      Date.parse(event.utcInstant) >= first &&
      Date.parse(event.utcInstant) <= last
    )
    .map((event) => ({
      utcInstant: event.utcInstant,
      rashiIndex: event.enteredRashiIndex!,
    }));

  const intervals = validateLunarMonthSequence({ newMoons, solarIngresses });
  assert.deepEqual(
    intervals.map((interval) => interval.kind),
    ["regular", "kshaya_candidate", "adhika", "regular"],
  );
  assert.deepEqual(
    intervals.map((interval) => interval.solarIngressCount),
    [1, 2, 0, 1],
  );
  // The following Mesha ingress is after the last new-moon boundary and
  // therefore belongs to the next lunation, not the [14 Mar, 13 Apr) one.
  assert.equal(
    events.find((event) => event.id === "solar-ingress-mesha-1983-04-14")?.kind,
    "solar_ingress",
  );
});
