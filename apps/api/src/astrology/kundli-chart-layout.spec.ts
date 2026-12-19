import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildKundliChartLayout } from "./kundli-chart-layout";

const placements = [
  { id: "sun", signIndex: 0, longitudeDegrees: 1 },
  { id: "moon", signIndex: 3, longitudeDegrees: 91 },
  { id: "rahu", signIndex: 11, longitudeDegrees: 359 },
];

test("North Indian layout fixes houses and derives signs from the ascendant", () => {
  const layout = buildKundliChartLayout("north_indian", 2, placements);
  assert.equal(layout.cells.length, 12);
  assert.deepEqual(layout.cells.map((cell) => cell.houseNumber), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.deepEqual(layout.cells.map((cell) => cell.signIndex), [2,3,4,5,6,7,8,9,10,11,0,1]);
  assert.equal(layout.cells[10].placements[0].id, "sun");
  assert.equal(layout.cells[1].placements[0].id, "moon");
  assert.equal(layout.cells[9].placements[0].id, "rahu");
});

test("South Indian layout fixes signs and derives houses from the ascendant", () => {
  const layout = buildKundliChartLayout("south_indian", 2, placements);
  assert.equal(layout.cells.length, 16);
  for (const placement of placements) {
    const cell = layout.cells.find((candidate) => candidate.signIndex === placement.signIndex);
    assert.ok(cell);
    assert.equal(cell.houseNumber, ((placement.signIndex - 2 + 12) % 12) + 1);
    assert.equal(cell.placements[0].id, placement.id);
  }
  assert.equal(layout.cells.filter((cell) => cell.signIndex >= 0 && cell.signIndex <= 11).length, 12);
});

test("supports all twelve ascendant signs for both chart styles", () => {
  for (let ascendant = 0; ascendant < 12; ascendant++) {
    const north = buildKundliChartLayout("north_indian", ascendant, placements);
    const south = buildKundliChartLayout("south_indian", ascendant, placements);
    assert.deepEqual(north.cells.map((cell) => cell.houseNumber), Array.from({ length: 12 }, (_, i) => i + 1));
    assert.equal(new Set(south.cells.filter((cell) => cell.houseNumber > 0).map((cell) => cell.signIndex)).size, 12);
  }
});

test("rejects duplicate placement IDs regardless of case or surrounding whitespace", () => {
  assert.throws(
    () => buildKundliChartLayout("north_indian", 0, [
      { id: "Sun", signIndex: 0, longitudeDegrees: 1 },
      { id: " sun ", signIndex: 0, longitudeDegrees: 2 },
    ]),
    /unique/i,
  );
});

test("rejects invalid ascendants, unsupported styles and inconsistent placements", () => {
  assert.throws(() => buildKundliChartLayout("north_indian", 12, []), /Ascendant/);
  assert.throws(() => buildKundliChartLayout("east_indian" as never, 0, []), /Unsupported/);
  assert.throws(() => buildKundliChartLayout("north_indian", 0, [{ id: "sun", signIndex: 1, longitudeDegrees: 1 }]), /must match its longitude/);
  assert.throws(() => buildKundliChartLayout("north_indian", 0, [{ id: "sun", signIndex: 0, longitudeDegrees: 360 }]), /\[0, 360\)/);
});
