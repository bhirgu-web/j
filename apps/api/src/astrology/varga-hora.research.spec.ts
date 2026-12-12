import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateHoraVargaResearch } from "./varga-hora.research";

test("maps odd signs to Sun Hora then Moon Hora", () => {
  const first = calculateHoraVargaResearch(1, 0);
  const second = calculateHoraVargaResearch(1, 15);
  assert.equal(first.horaSign, 5);
  assert.equal(first.horaLord, "Sun");
  assert.equal(first.horaDegree, 0);
  assert.equal(second.horaSign, 4);
  assert.equal(second.horaLord, "Moon");
  assert.equal(second.horaDegree, 0);
});

test("maps even signs to Moon Hora then Sun Hora", () => {
  const first = calculateHoraVargaResearch(2, 0);
  const second = calculateHoraVargaResearch(2, 15);
  assert.equal(first.horaSign, 4);
  assert.equal(first.horaLord, "Moon");
  assert.equal(second.horaSign, 5);
  assert.equal(second.horaLord, "Sun");
});

test("preserves within-Hora degree and handles half-open boundaries", () => {
  const before = calculateHoraVargaResearch(1, 14.999999);
  const at = calculateHoraVargaResearch(1, 15);
  const last = calculateHoraVargaResearch(12, 29.999999);
  assert.equal(before.segment, "first");
  assert.ok(before.horaDegree < 30);
  assert.equal(at.segment, "second");
  assert.equal(at.horaDegree, 0);
  assert.ok(last.horaDegree < 30);
  assert.equal(last.releaseStatus, "research_only");
});

test("rejects invalid sign and degree inputs", () => {
  assert.throws(() => calculateHoraVargaResearch(0, 1), /1 to 12/);
  assert.throws(() => calculateHoraVargaResearch(13, 1), /1 to 12/);
  assert.throws(() => calculateHoraVargaResearch(1, 30), /\[0, 30\)/);
  assert.throws(() => calculateHoraVargaResearch(1, Number.NaN), /\[0, 30\)/);
});
