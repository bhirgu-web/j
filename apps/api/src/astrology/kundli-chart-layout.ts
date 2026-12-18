/**
 * Deterministic chart-cell layouts for North Indian (house-fixed) and
 * South Indian (sign-fixed) Kundli renderers. This module does not draw SVG.
 */
export const KUNDLI_CHART_LAYOUT_VERSION = "kundli-north-south-cell-layout-v1";
export type KundliChartStyle = "north_indian" | "south_indian";

export interface KundliChartPlacement {
  id: string;
  signIndex: number;
  longitudeDegrees: number;
}

export interface KundliChartCell {
  cellIndex: number;
  houseNumber: number;
  signIndex: number;
  placements: KundliChartPlacement[];
}

export interface KundliChartLayout {
  version: typeof KUNDLI_CHART_LAYOUT_VERSION;
  style: KundliChartStyle;
  ascendantSignIndex: number;
  cells: KundliChartCell[];
}

const NORTH_HOUSE_CELL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
// South Indian perimeter order, clockwise from top-left: Pisces through Gemini,
// then Cancer/Leo, Virgo through Sagittarius, then Capricorn/Aquarius.
const SOUTH_SIGN_CELL = [1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4, 0] as const;

export function buildKundliChartLayout(
  style: KundliChartStyle,
  ascendantSignIndex: number,
  placements: readonly KundliChartPlacement[],
): KundliChartLayout {
  if (style !== "north_indian" && style !== "south_indian") throw new RangeError("Unsupported Kundli chart style.");
  if (!Number.isInteger(ascendantSignIndex) || ascendantSignIndex < 0 || ascendantSignIndex > 11) {
    throw new RangeError("Ascendant sign index must be an integer from 0 to 11.");
  }
  if (!Array.isArray(placements)) throw new TypeError("Chart placements must be an array.");

  // A chart placement ID represents one body/point. Duplicate IDs can silently
  // render the same graha twice and conceal a missing placement, so reject them
  // case-insensitively after trimming surrounding whitespace.
  const seenPlacementIds = new Set<string>();
  for (const placement of placements) {
    if (!placement || typeof placement.id !== "string" || placement.id.trim().length === 0) {
      throw new TypeError("Every placement requires a non-empty id.");
    }
    const normalizedId = placement.id.trim().toLocaleLowerCase("en-US");
    if (seenPlacementIds.has(normalizedId)) {
      throw new TypeError("Chart placement IDs must be unique (case-insensitive).");
    }
    seenPlacementIds.add(normalizedId);
    if (!Number.isInteger(placement.signIndex) || placement.signIndex < 0 || placement.signIndex > 11) {
      throw new RangeError("Placement sign index must be an integer from 0 to 11.");
    }
    if (!Number.isFinite(placement.longitudeDegrees) || placement.longitudeDegrees < 0 || placement.longitudeDegrees >= 360) {
      throw new RangeError("Placement longitude must be in [0, 360).");
    }
    if (Math.floor(placement.longitudeDegrees / 30) !== placement.signIndex) {
      throw new RangeError("Placement sign index must match its longitude.");
    }
  }

  const cells: KundliChartCell[] = Array.from({ length: style === "north_indian" ? 12 : 16 }, (_, cellIndex) => ({
    cellIndex,
    houseNumber: 0,
    signIndex: 0,
    placements: [],
  }));
  if (style === "north_indian") {
    for (let house = 1; house <= 12; house++) {
      const signIndex = (ascendantSignIndex + house - 1) % 12;
      const cellIndex = NORTH_HOUSE_CELL[house - 1];
      cells[cellIndex] = { cellIndex, houseNumber: house, signIndex, placements: [] };
    }
    for (const placement of placements) {
      const houseNumber = ((placement.signIndex - ascendantSignIndex + 12) % 12) + 1;
      cells[NORTH_HOUSE_CELL[houseNumber - 1]].placements.push({ ...placement });
    }
  } else {
    for (let signIndex = 0; signIndex < 12; signIndex++) {
      const cellIndex = SOUTH_SIGN_CELL[signIndex];
      const houseNumber = ((signIndex - ascendantSignIndex + 12) % 12) + 1;
      cells[cellIndex] = { cellIndex, houseNumber, signIndex, placements: [] };
    }
    for (const placement of placements) cells[SOUTH_SIGN_CELL[placement.signIndex]].placements.push({ ...placement });
  }
  return { version: KUNDLI_CHART_LAYOUT_VERSION, style, ascendantSignIndex, cells };
}
