import React from "react";

type Placement = { id: string };
type ChartCell = { cellIndex: number; houseNumber: number; signIndex: number; placements: Placement[] };
type ChartLayout = { ascendantSignIndex: number; cells: ChartCell[] };

type Props = {
  layout: ChartLayout;
  chartStyle: "northIndian" | "southIndian";
  division: string;
  signNames: string[];
};

const NORTH_REGIONS: Array<{ points: string; x: number; y: number }> = [
  { points: "200,0 300,100 200,200 100,100", x: 200, y: 88 },
  { points: "0,0 200,0 100,100", x: 100, y: 43 },
  { points: "0,0 100,100 0,200", x: 42, y: 100 },
  { points: "0,200 100,100 200,200 100,300", x: 100, y: 200 },
  { points: "0,200 100,300 0,400", x: 42, y: 300 },
  { points: "0,400 100,300 200,400", x: 100, y: 357 },
  { points: "200,400 100,300 200,200 300,300", x: 200, y: 312 },
  { points: "200,400 300,300 400,400", x: 300, y: 357 },
  { points: "400,400 300,300 400,200", x: 358, y: 300 },
  { points: "400,200 300,300 200,200 300,100", x: 300, y: 200 },
  { points: "400,200 300,100 400,0", x: 358, y: 100 },
  { points: "400,0 300,100 200,0", x: 300, y: 43 },
];

// Keep full planet names, but wrap them into SVG tspans instead of allowing
// the browser to paint one clipped, unbroken line across a house boundary.
function wrapPlacementLabels(placements: Placement[], maxChars = 18): string[] {
  const words = placements.map((placement) => placement.id);
  if (words.length === 0) return ["—"];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} · ${word}` : word;
    if (line && candidate.length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function isCompleteLayout(layout: ChartLayout, chartStyle: Props["chartStyle"]): boolean {
  if (chartStyle !== "northIndian" && chartStyle !== "southIndian") return false;
  const expectedCellCount = chartStyle === "northIndian" ? 12 : 16;
  if (!layout || typeof layout !== "object" || !Number.isInteger(layout.ascendantSignIndex) || layout.ascendantSignIndex < 0 || layout.ascendantSignIndex > 11 || !Array.isArray(layout.cells) || layout.cells.length !== expectedCellCount) return false;

  const cellIndexes = new Set<number>();
  const houses = new Set<number>();
  const signs = new Set<number>();
  const placementIds = new Set<string>();
  for (const [arrayIndex, cell] of layout.cells.entries()) {
    if (!cell || typeof cell !== "object") return false;
    if (!Number.isInteger(cell.cellIndex) || cell.cellIndex !== arrayIndex || cell.cellIndex < 0 || cell.cellIndex >= expectedCellCount) return false;
    if (cellIndexes.has(cell.cellIndex) || !Array.isArray(cell.placements)) return false;
    cellIndexes.add(cell.cellIndex);

    if (cell.houseNumber === 0 && chartStyle === "southIndian") {
      if (cell.placements.length !== 0) return false;
      continue;
    }
    if (!Number.isInteger(cell.houseNumber) || cell.houseNumber < 1 || cell.houseNumber > 12) return false;
    if (!Number.isInteger(cell.signIndex) || cell.signIndex < 0 || cell.signIndex > 11) return false;
    if (cell.signIndex !== (layout.ascendantSignIndex + cell.houseNumber - 1) % 12) return false;
    if (houses.has(cell.houseNumber) || signs.has(cell.signIndex)) return false;
    houses.add(cell.houseNumber);
    signs.add(cell.signIndex);
    for (const placement of cell.placements) {
      if (!placement || typeof placement !== "object" || typeof placement.id !== "string" || placement.id.trim().length === 0) return false;
      const identity = placement.id.trim().toLocaleLowerCase("en-US");
      if (placementIds.has(identity)) return false;
      placementIds.add(identity);
    }
  }
  return houses.size === 12 && signs.size === 12 && cellIndexes.size === expectedCellCount;
}

export default function KundliChartVisual({ layout, chartStyle, division, signNames }: Props) {
  const validSignNames =
    Array.isArray(signNames) &&
    signNames.length === 12 &&
    signNames.every((name) => typeof name === "string" && name.trim().length > 0);
  if (!validSignNames || !isCompleteLayout(layout, chartStyle)) {
    return (
      <p role="status" aria-live="polite" style={{ padding: 12, border: "1px solid #d9cdbb", borderRadius: 8, color: "#765b3b" }}>
        कुंडली चार्ट का डेटा अधूरा या असंगत है। कृपया गणना दोबारा करें।
      </p>
    );
  }

  if (chartStyle === "northIndian") {
    return (
      <div aria-label={`D${division} उत्तर भारतीय जन्म कुंडली`} style={{ width: "100%", maxWidth: 520, margin: "14px auto" }}>
        <svg role="img" aria-label="उत्तर भारतीय हीरे के आकार का बारह भाव कुंडली चार्ट" viewBox="0 0 400 400" style={{ display: "block", width: "100%", height: "auto", background: "#fffdf9", border: "1px solid #bda987", borderRadius: 8 }}>
          {layout.cells.filter((cell) => cell.houseNumber > 0).map((cell) => {
            const region = NORTH_REGIONS[cell.houseNumber - 1];
            if (!region) return null;
            const crowded = cell.placements.length > 4;
            const placementLines = crowded ? [`${cell.placements.length} स्थितियाँ`] : wrapPlacementLabels(cell.placements);
            const lineHeight = 12;
            return (
              <g key={cell.cellIndex}>
                <polygon points={region.points} fill={cell.houseNumber === 1 ? "#f5ead8" : "#fffdf9"} stroke="#9d805a" strokeWidth="1.4" />
                <text x={region.x} y={region.y - 10} textAnchor="middle" fontSize="11" fill="#8a6736">भाव {cell.houseNumber}</text>
                <text x={region.x} y={region.y + 7} textAnchor="middle" fontSize="13" fontWeight="600" fill="#30251e">{signNames[cell.signIndex] ?? "—"}</text>
                <text x={region.x} y={region.y + 23} textAnchor="middle" fontSize={placementLines.length > 4 ? "8.5" : "10"} fill="#30251e">
                  {placementLines.map((line, index) => <tspan key={index} x={region.x} dy={index === 0 ? 0 : lineHeight}>{line}</tspan>)}
                </text>
              </g>
            );
          })}
        </svg>
        {layout.cells.some((cell) => cell.placements.length > 4) ? (
          <section aria-label="ग्रहों की पूरी सूची" style={{ marginTop: 10, padding: 12, border: "1px solid #cdbb9e", borderRadius: 8, background: "#fffdf9" }}>
            <strong style={{ display: "block", marginBottom: 8 }}>ग्रह स्थिति — पूरा विवरण</strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 8 }}>
              {layout.cells.filter((cell) => cell.placements.length > 0).map((cell) => (
                <div key={cell.cellIndex} style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 12 }}>भाव {cell.houseNumber} · {signNames[cell.signIndex]}</strong>
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, lineHeight: 1.5, overflowWrap: "anywhere" }}>
                    {cell.placements.map((placement) => <li key={placement.id}>{placement.id}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div aria-label={`D${division} दक्षिण भारतीय जन्म कुंडली`} style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", alignItems: "start", gap: 4, margin: "14px 0" }}>
      {layout.cells.map((cell) => (
        <div key={cell.cellIndex} style={{ minHeight: 78, alignSelf: "start", minWidth: 0, border: "1px solid #cdbb9e", borderRadius: 5, padding: 6, background: cell.houseNumber === 1 ? "#f5ead8" : "#fffdf9", fontSize: 12, overflowWrap: "anywhere" }}>
          {cell.houseNumber > 0 ? <>
            <strong>राशि {signNames[cell.signIndex]}</strong>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 3, fontSize: 10, lineHeight: 1.25 }}>
              {cell.placements.length > 0 ? cell.placements.map((placement) => <span key={placement.id}>{placement.id}</span>) : <span>—</span>}
            </div>
            <small>भाव {cell.houseNumber}</small>
          </> : ""}
        </div>
      ))}
    </div>
  );
}
