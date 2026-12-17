import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildKundliChartLayout } from "./kundli-chart-layout";

const placements = [
  { id: "Sun", signIndex: 0, longitudeDegrees: 12 },
  { id: "Moon", signIndex: 6, longitudeDegrees: 190 },
  { id: "Mars", signIndex: 11, longitudeDegrees: 359.9 },
];

test("North Indian layout is house-fixed and maps all twelve houses exactly once", () => {
  const layout = buildKundliChartLayout("north_indian", 3, placements);
  assert.equal(layout.cells.length, 12);
  assert.deepEqual(layout.cells.map((cell) => cell.houseNumber), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.deepEqual(layout.cells.map((cell) => cell.signIndex), Array.from({ length: 12 }, (_, i) => (3 + i) % 12));
  assert.equal(layout.cells.find((cell) => cell.houseNumber === 10)?.placements[0].id, "Sun");
  assert.equal(layout.cells.find((cell) => cell.houseNumber === 4)?.placements[0].id, "Moon");
  assert.equal(layout.cells.find((cell) => cell.houseNumber === 9)?.placements[0].id, "Mars");
});

test("South Indian layout is sign-fixed with twelve unique perimeter cells", () => {
  const layout = buildKundliChartLayout("south_indian", 3, placements);
  assert.equal(layout.cells.length, 16);
  const occupied = layout.cells.filter((cell) => cell.houseNumber > 0);
  assert.equal(occupied.length, 12);
  assert.equal(new Set(occupied.map((cell) => cell.signIndex)).size, 12);
  assert.equal(new Set(occupied.map((cell) => cell.cellIndex)).size, 12);
  assert.equal(occupied.find((cell) => cell.signIndex === 0)?.houseNumber, 10);
  assert.equal(occupied.find((cell) => cell.signIndex === 6)?.houseNumber, 4);
  assert.equal(occupied.find((cell) => cell.signIndex === 11)?.houseNumber, 9);
});

test("chart layout rejects inconsistent placements and invalid inputs", () => {
  assert.throws(() => buildKundliChartLayout("north_indian", 12, []), /Ascendant sign/);
  assert.throws(() => buildKundliChartLayout("north_indian", 0, [{ id: "Sun", signIndex: 1, longitudeDegrees: 10 }]), /must match its longitude/);
  assert.throws(() => buildKundliChartLayout("north_indian", 0, [{ id: "", signIndex: 0, longitudeDegrees: 10 }]), /non-empty id/);
  assert.throws(() => buildKundliChartLayout("north_indian", 0, [{ id: "Sun", signIndex: 0, longitudeDegrees: 360 }]), /longitude must be in/);
});

test("chart layout rejects duplicate graha identities regardless of case or surrounding whitespace", () => {
  const duplicateIds = [
    { id: "Sun", signIndex: 0, longitudeDegrees: 12 },
    { id: " sun ", signIndex: 6, longitudeDegrees: 190 },
  ];
  assert.throws(
    () => buildKundliChartLayout("north_indian", 0, duplicateIds),
    /IDs must be unique/,
  );
});

test("all ascendant signs preserve one-to-one house/sign mapping in both chart styles", () => {
  for (let ascendantSignIndex = 0; ascendantSignIndex < 12; ascendantSignIndex += 1) {
    const north = buildKundliChartLayout("north_indian", ascendantSignIndex, placements);
    assert.equal(north.cells.length, 12);
    assert.deepEqual(
      north.cells.map((cell) => cell.signIndex),
      Array.from({ length: 12 }, (_, houseIndex) => (ascendantSignIndex + houseIndex) % 12),
    );
    assert.deepEqual(north.cells.map((cell) => cell.houseNumber), Array.from({ length: 12 }, (_, index) => index + 1));

    const south = buildKundliChartLayout("south_indian", ascendantSignIndex, placements);
    const occupied = south.cells.filter((cell) => cell.houseNumber > 0);
    assert.equal(occupied.length, 12);
    assert.equal(new Set(occupied.map((cell) => cell.signIndex)).size, 12);
    assert.equal(new Set(occupied.map((cell) => cell.cellIndex)).size, 12);
    for (const cell of occupied) {
      assert.equal(cell.houseNumber, ((cell.signIndex - ascendantSignIndex + 12) % 12) + 1);
    }
  }
});

test("every placement is preserved exactly once and input objects are not mutated", () => {
  const input = placements.map((placement) => ({ ...placement }));
  const original = structuredClone(input);
  for (const style of ["north_indian", "south_indian"] as const) {
    const layout = buildKundliChartLayout(style, 8, input);
    const rendered = layout.cells.flatMap((cell) => cell.placements);
    assert.equal(rendered.length, input.length);
    assert.deepEqual(rendered.map((placement) => placement.id).sort(), input.map((placement) => placement.id).sort());
  }
  assert.deepEqual(input, original);
});
