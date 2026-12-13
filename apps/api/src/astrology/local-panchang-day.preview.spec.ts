import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateLocalPanchangDayPreview } from "./local-panchang-day.preview";
import { calculateLocalSunrise } from "./local-sunrise";

test("composes sunrise-based local Panchang limbs and daily celestial events", () => {
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    elevationMeters: 430,
  });

  assert.equal(result.releaseStatus, "research_only");
  assert.equal(result.localDate, "2024-04-08");
  assert.ok(result.sunrise);
  assert.ok(result.sunset);
  assert.ok(result.snapshotUtc);
  assert.ok(result.vara);
  assert.equal(result.vara.name, "Monday");
  assert.equal(result.vara.nameHi, "सोमवार");
  assert.ok(result.tithi);
  assert.ok(result.nakshatraPada);
  assert.ok(result.nakshatraPada.ordinal >= 1 && result.nakshatraPada.ordinal <= 27);
  assert.ok(result.nakshatraPada.pada >= 1 && result.nakshatraPada.pada <= 4);
  assert.ok(result.karana);
  assert.ok(result.yoga);
  assert.ok(result.tithiBoundaries);
  assert.ok(result.karanaBoundaries);
  assert.ok(result.yogaBoundaries);
  assert.ok(result.yogaBoundaries.durationMinutes > 0);
  assert.ok(result.karanaBoundaries.durationMinutes > 0);
  assert.ok(result.nakshatraBoundaries);
  assert.ok(result.daytimeMuhurta);
  assert.equal(result.daytimeMuhurta?.releaseStatus, "research_only");
  assert.deepEqual(result.daytimeMuhurta?.intervals.map((item) => item.kind), ["rahu_kaal", "yamaganda", "gulika"]);
  assert.ok(result.horaPeriods);
  assert.equal(result.horaPeriods?.releaseStatus, "research_only");
  assert.equal(result.horaPeriods?.periods.length, 24);
  assert.equal(result.horaPeriods?.periods[0].planet, "Moon");
  assert.ok(result.choghadiya);
  assert.equal(result.choghadiya?.releaseStatus, "research_only");
  assert.ok(result.lunarMonth);
  assert.equal(result.lunarMonth?.releaseStatus, "research_only");
  assert.equal(result.lunarMonth?.monthNaming, "not_assigned");
  assert.ok(result.lunarMonth?.fullMoon);
  assert.ok(Date.parse(result.lunarMonth!.previousNewMoon.utcInstant) < Date.parse(result.lunarMonth!.fullMoon.utcInstant));
  assert.ok(Date.parse(result.lunarMonth!.fullMoon.utcInstant) < Date.parse(result.lunarMonth!.nextNewMoon.utcInstant));
  assert.ok(result.lunarMonth!.fullMoonSolarSignIndex >= 0 && result.lunarMonth!.fullMoonSolarSignIndex <= 11);
  assert.equal(result.namedLunarMonth, null);
  assert.ok(Date.parse(result.lunarMonth!.previousNewMoon.utcInstant) < Date.parse(result.snapshotUtc!));
  assert.ok(Date.parse(result.snapshotUtc!) < Date.parse(result.lunarMonth!.nextNewMoon.utcInstant));
  assert.equal(result.choghadiya?.intervals.length, 16);
  assert.equal(result.choghadiya?.vara, "Monday");
  assert.ok(Date.parse(result.nakshatraBoundaries.nakshatraStart.utcInstant) < Date.parse(result.snapshotUtc!));
  assert.ok(Date.parse(result.snapshotUtc!) < Date.parse(result.nakshatraBoundaries.nakshatraEnd.utcInstant));
  assert.ok(Date.parse(result.tithiBoundaries.tithiStart.utcInstant) < Date.parse(result.snapshotUtc!));
  assert.ok(Date.parse(result.snapshotUtc!) < Date.parse(result.tithiBoundaries.tithiEnd.utcInstant));
  assert.ok(result.limitations.some((item) => item.includes("not a Rashtriya Panchang")));
});

test("rejects invalid civil dates and timezones", () => {
  assert.throws(() => calculateLocalPanchangDayPreview({
    localDate: "2024-02-30",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  }));
  assert.throws(() => calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Not/AZone",
    latitude: 26.9124,
    longitude: 75.7873,
  }));
});

test("returns no sunrise snapshot when the local date has no sunrise", () => {
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-06-21",
    timeZone: "UTC",
    latitude: 89,
    longitude: 0,
  });
  assert.equal(result.sunrise, null);
  assert.equal(result.snapshotUtc, null);
  assert.equal(result.vara, null);
  assert.equal(result.tithi, null);
  assert.equal(result.nakshatraPada, null);
  assert.equal(result.karana, null);
  assert.equal(result.yoga, null);
  assert.equal(result.tithiBoundaries, null);
  assert.equal(result.karanaBoundaries, null);
  assert.equal(result.yogaBoundaries, null);
  assert.equal(result.nakshatraBoundaries, null);
  assert.equal(result.daytimeMuhurta, null);
  assert.equal(result.horaPeriods, null);
  assert.equal(result.choghadiya, null);
  assert.equal(result.lunarMonth, null);
  assert.equal(result.namedLunarMonth, null);
});

test("optionally includes all Panchang-day transitions from sunrise to the next sunrise", () => {
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    includeAllDayTransitions: true,
  });
  assert.ok(result.dayTransitions);
  assert.equal(result.dayTransitions?.releaseStatus, "research_only");
  assert.equal(result.dayTransitions?.startUtc, result.sunrise?.utcInstant);
  assert.equal(result.dayTransitions?.endUtc, calculateLocalPanchangDayPreview({
    localDate: "2024-04-09", timeZone: "Asia/Kolkata", latitude: 26.9124, longitude: 75.7873,
  }).sunrise?.utcInstant);
  assert.ok(Date.parse(result.dayTransitions!.startUtc) < Date.parse(result.dayTransitions!.endUtc));
  for (const limb of ["tithi", "karana", "yoga", "nakshatra"] as const) {
    assert.ok(result.dayTransitions?.transitions.some((transition) => transition.limb === limb));
  }
});


test("daily local preview resolves Rahu Kaal, Yamaganda and Gulika from an explicit weekday convention", () => {
  const row = {
    rahu_kaal: 2,
    yamaganda: 4,
    gulika: 6,
  };
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    dayPeriodConvention: {
      conventionId: "test-jaipur-day-periods-v1",
      sourceReferenceIds: ["test-source:regional-day-periods"],
      segmentByWeekday: {
        0: row, 1: row, 2: row, 3: row, 4: row, 5: row, 6: row,
      },
    },
  });

  assert.ok(result.dayPeriods);
  assert.equal(result.dayPeriods?.releaseStatus, "research_only");
  assert.equal(result.dayPeriods?.weekdayIndex, 1);
  assert.equal(result.dayPeriods?.periods.rahu_kaal.segmentNumber, 2);
  assert.equal(result.dayPeriods?.periods.yamaganda.segmentNumber, 4);
  assert.equal(result.dayPeriods?.periods.gulika.segmentNumber, 6);
  assert.deepEqual(result.dayPeriods?.sourceReferenceIds, ["test-source:regional-day-periods"]);
});


test("daily local preview exposes a source-configured Choghadiya profile with explicit night weekday", () => {
  const sequence = Array.from({ length: 8 }, (_, index) => ({
    name: `period-${index + 1}`,
    nature: "neutral" as const,
  }));
  const convention = {
    conventionId: "test-jaipur-choghadiya-v1",
    sourceReferenceIds: ["test-source:regional-choghadiya"],
    daySequenceByWeekday: { 0: sequence, 1: sequence, 2: sequence, 3: sequence, 4: sequence, 5: sequence, 6: sequence },
    nightSequenceByWeekday: { 0: sequence, 1: sequence, 2: sequence, 3: sequence, 4: sequence, 5: sequence, 6: sequence },
  };
  const input = {
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    choghadiyaConvention: convention,
    choghadiyaNightWeekdayIndex: 2,
  };
  const result = calculateLocalPanchangDayPreview(input);
  assert.ok(result.choghadiyaProfile);
  assert.equal(result.choghadiyaProfile?.releaseStatus, "research_only");
  assert.equal(result.choghadiyaProfile?.dayWeekdayIndex, 1);
  assert.equal(result.choghadiyaProfile?.nightWeekdayIndex, 2);
  assert.equal(result.choghadiyaProfile?.day.length, 8);
  assert.equal(result.choghadiyaProfile?.night.length, 8);
  assert.deepEqual(result.choghadiyaProfile?.sourceReferenceIds, ["test-source:regional-choghadiya"]);
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...input,
    choghadiyaNightWeekdayIndex: undefined,
  }), /explicit Choghadiya nightWeekdayIndex/);
});


test("Choghadiya profile remains unresolved when sunrise is absent", () => {
  const sequence = Array.from({ length: 8 }, (_, index) => ({
    name: `period-${index + 1}`,
    nature: "neutral" as const,
  }));
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-06-21",
    timeZone: "UTC",
    latitude: 89,
    longitude: 0,
    choghadiyaConvention: {
      conventionId: "test-polar-choghadiya-v1",
      sourceReferenceIds: ["test-source:polar-choghadiya"],
      daySequenceByWeekday: { 0: sequence, 1: sequence, 2: sequence, 3: sequence, 4: sequence, 5: sequence, 6: sequence },
      nightSequenceByWeekday: { 0: sequence, 1: sequence, 2: sequence, 3: sequence, 4: sequence, 5: sequence, 6: sequence },
    },
    choghadiyaNightWeekdayIndex: 5,
  });
  assert.equal(result.sunrise, null);
  assert.equal(result.choghadiyaProfile, null);
});

test("daily local preview rejects out-of-range explicit Choghadiya night weekday", () => {
  const sequence = Array.from({ length: 8 }, (_, index) => ({
    name: `period-${index + 1}`,
    nature: "neutral" as const,
  }));
  const convention = {
    conventionId: "test-jaipur-choghadiya-v1",
    sourceReferenceIds: ["test-source:regional-choghadiya"],
    daySequenceByWeekday: { 0: sequence, 1: sequence, 2: sequence, 3: sequence, 4: sequence, 5: sequence, 6: sequence },
    nightSequenceByWeekday: { 0: sequence, 1: sequence, 2: sequence, 3: sequence, 4: sequence, 5: sequence, 6: sequence },
  };
  assert.throws(() => calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    choghadiyaConvention: convention,
    choghadiyaNightWeekdayIndex: 7,
  }), /Sunday=0 through Saturday=6/);
});


test("local preview assigns a lunar month only with an explicit naming convention", () => {
  const names = Array.from({ length: 12 }, (_, index) => ({
    solarSignIndex: index,
    nameEn: `Fixture month ${index + 1}`,
    nameHi: `परीक्षण मास ${index + 1}`,
  }));
  const convention = {
    conventionId: "test-lunar-month-profile-v1",
    sourceReferenceIds: ["test-source:lunar-month-profile"],
    namingBasis: "Test fixture mapping; not a traditional calendar claim.",
    namesByFullMoonSolarSign: names,
  };
  const base = {
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
  };
  const result = calculateLocalPanchangDayPreview({
    ...base,
    lunarMonthSystem: "amanta",
    lunarMonthNamingConvention: convention,
  });
  assert.ok(result.namedLunarMonth);
  assert.equal(result.namedLunarMonth?.monthSystem, "amanta");
  assert.equal(result.namedLunarMonth?.fullMoonSolarSignIndex, result.lunarMonth?.fullMoonSolarSignIndex);
  assert.equal(result.namedLunarMonth?.releaseStatus, "research_only");
  assert.deepEqual(result.namedLunarMonth?.sourceReferenceIds, ["test-source:lunar-month-profile"]);
  assert.equal(result.lunarMonth?.monthNaming, "not_assigned");
});

test("local preview rejects a partially supplied lunar month naming profile", () => {
  assert.throws(() => calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    lunarMonthSystem: "amanta",
  }), /must be supplied together/);
});


test("local preview exposes Samvatsara only from explicit cycle index and convention", () => {
  const names = Array.from({ length: 60 }, (_, index) => ({
    index: index + 1,
    nameEn: `Fixture year ${index + 1}`,
    nameHi: `परीक्षण वर्ष ${index + 1}`,
  }));
  const convention = {
    conventionId: "test-samvatsara-profile-v1",
    sourceReferenceIds: ["test-source:samvatsara-cycle"],
    yearIndexBasis: "Caller supplies index; no era conversion in this fixture.",
    names,
  };
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    samvatsaraCycleYearIndex: 7,
    samvatsaraConvention: convention,
  });
  assert.equal(result.samvatsara?.cycleYearIndex, 7);
  assert.equal(result.samvatsara?.nameEn, "Fixture year 7");
  assert.equal(result.samvatsara?.releaseStatus, "research_only");
  assert.throws(() => calculateLocalPanchangDayPreview({
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    samvatsaraCycleYearIndex: 7,
  }), /must be supplied together/);
});


test("validates optional calendar profile contracts before attempting location astronomy", () => {
  const polar = {
    localDate: "2024-06-21",
    timeZone: "UTC",
    latitude: 89,
    longitude: 0,
  };
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    lunarMonthSystem: "amanta",
  }), /lunarMonthSystem and lunarMonthNamingConvention/);
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    lunarMonthSystem: "unknown" as any,
    lunarMonthNamingConvention: {} as any,
  }), /lunarMonthSystem must be amanta or purnimanta/);
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    samvatsaraCycleYearIndex: 0,
    samvatsaraConvention: {} as any,
  }), /integer from 1 through 60/);
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    samvatsaraConvention: {} as any,
  }), /samvatsaraCycleYearIndex and samvatsaraConvention/);
});


test("daily preview keeps solar and lunar events on the requested local civil date", () => {
  const input = {
    localDate: "2024-04-08",
    timeZone: "Asia/Kolkata",
    latitude: 26.9124,
    longitude: 75.7873,
    elevationMeters: 430,
  };
  const result = calculateLocalPanchangDayPreview(input);
  assert.ok(result.sunrise);
  assert.ok(result.sunset);
  assert.equal(result.snapshotUtc, result.sunrise?.utcInstant);
  assert.ok(Date.parse(result.sunrise!.utcInstant) < Date.parse(result.sunset!.utcInstant));

  const localDateOf = (utcInstant: string) => new Intl.DateTimeFormat("en-CA", {
    timeZone: input.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(utcInstant));

  assert.equal(localDateOf(result.sunrise!.utcInstant), input.localDate);
  assert.equal(localDateOf(result.sunset!.utcInstant), input.localDate);
  for (const event of [result.moonrise, result.moonset]) {
    if (event) assert.equal(localDateOf(event.utcInstant), input.localDate);
  }
});

test("daily preview never emits daylight periods without both solar boundaries", () => {
  const row = { rahu_kaal: 2, yamaganda: 4, gulika: 6 };
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-06-21",
    timeZone: "UTC",
    latitude: 89,
    longitude: 0,
    dayPeriodConvention: {
      conventionId: "test-polar-day-periods-v1",
      sourceReferenceIds: ["test-source:polar-day-periods"],
      segmentByWeekday: {
        0: row, 1: row, 2: row, 3: row, 4: row, 5: row, 6: row,
      },
    },
  });
  assert.equal(result.sunrise, null);
  assert.equal(result.sunset, null);
  assert.equal(result.dayPeriods, null);
  assert.equal(result.daytimeMuhurta, null);
});

test("all-day transition enumeration follows the local sunrise-to-next-sunrise Panchang day", () => {
  const input = {
    localDate: "2024-03-10",
    timeZone: "America/New_York",
    latitude: 40.7128,
    longitude: -74.006,
  };
  const result = calculateLocalPanchangDayPreview({
    ...input,
    includeAllDayTransitions: true,
  });
  const nextSunrise = calculateLocalSunrise({
    ...input,
    localDate: "2024-03-11",
  });
  assert.ok(result.sunrise);
  assert.ok(nextSunrise);
  assert.ok(result.dayTransitions);
  assert.equal(result.dayTransitions?.startUtc, result.sunrise?.utcInstant);
  assert.equal(result.dayTransitions?.endUtc, nextSunrise?.utcInstant);
  assert.ok(Date.parse(result.dayTransitions!.endUtc) > Date.parse(result.dayTransitions!.startUtc));
  for (const transition of result.dayTransitions!.transitions) {
    assert.ok(Date.parse(transition.utcInstant) > Date.parse(result.dayTransitions!.startUtc));
    assert.ok(Date.parse(transition.utcInstant) <= Date.parse(result.dayTransitions!.endUtc));
  }
});

test("all-day transition enumeration remains unresolved when sunrise is unavailable", () => {
  const result = calculateLocalPanchangDayPreview({
    localDate: "2024-06-21",
    timeZone: "UTC",
    latitude: 89,
    longitude: 0,
    includeAllDayTransitions: true,
  });
  assert.equal(result.sunrise, null);
  assert.equal(result.dayTransitions, null);
});


test("validates optional Panchang flags and Choghadiya weekday before polar astronomy", () => {
  const polar = {
    localDate: "2024-06-21",
    timeZone: "UTC",
    latitude: 89,
    longitude: 0,
  };
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    includeAllDayTransitions: "yes" as any,
  }), /includeAllDayTransitions must be a boolean/);
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    choghadiyaNightWeekdayIndex: 1,
  }), /requires a Choghadiya convention/);
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    choghadiyaConvention: {} as any,
  }), /explicit Choghadiya nightWeekdayIndex/);
  assert.throws(() => calculateLocalPanchangDayPreview({
    ...polar,
    choghadiyaConvention: {} as any,
    choghadiyaNightWeekdayIndex: 7,
  }), /Sunday=0 through Saturday=6/);
});
