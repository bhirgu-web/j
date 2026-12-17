import React from "react";

type Placement = { id: string };
type ChartCell = { cellIndex: number; houseNumber: number; signIndex: number; placements: Placement[] };
type ChartLayout = { cells: ChartCell[] };

type Props = {
  layout: ChartLayout;
  chartStyle: "northIndian" | "southIndian";
  division: string;
  signNames: string[];
};

// North Indian charts use twelve fixed diamond/triangle regions. Cell order
// follows the API's house order (1 through 12), independent of the ascendant.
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

export default function KundliChartVisual({ layout, chartStyle, division, signNames }: Props) {
  if (chartStyle === "northIndian") {
    return (
      <div aria-label={`D${division} उत्तर भारतीय जन्म कुंडली`} style={{ width: "100%", maxWidth: 520, margin: "14px auto" }}>
        <svg role="img" aria-label="उत्तर भारतीय हीरे के आकार का बारह भाव कुंडली चार्ट" viewBox="0 0 400 400" style={{ display: "block", width: "100%", height: "auto", background: "#fffdf9", border: "1px solid #bda987", borderRadius: 8 }}>
          {layout.cells.filter((cell) => cell.houseNumber > 0).map((cell) => {
            const region = NORTH_REGIONS[cell.houseNumber - 1];
            if (!region) return null;
            return (
              <g key={cell.cellIndex}>
                <polygon points={region.points} fill={cell.houseNumber === 1 ? "#f5ead8" : "#fffdf9"} stroke="#9d805a" strokeWidth="1.4" />
                <text x={region.x} y={region.y - 10} textAnchor="middle" fontSize="11" fill="#8a6736">भाव {cell.houseNumber}</text>
                <text x={region.x} y={region.y + 7} textAnchor="middle" fontSize="13" fontWeight="600" fill="#30251e">{signNames[cell.signIndex] ?? "—"}</text>
                <text x={region.x} y={region.y + 25} textAnchor="middle" fontSize="11" fill="#30251e">
                  {cell.placements.map((placement) => placement.id).join(" · ") || "—"}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return (
    <div aria-label={`D${division} दक्षिण भारतीय जन्म कुंडली`} style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 4, margin: "14px 0" }}>
      {layout.cells.map((cell) => (
        <div key={cell.cellIndex} style={{ minHeight: 78, border: "1px solid #cdbb9e", borderRadius: 5, padding: 6, background: cell.houseNumber === 1 ? "#f5ead8" : "#fffdf9", fontSize: 12 }}>
          {cell.houseNumber > 0 ? <>
            <strong>राशि {signNames[cell.signIndex]}</strong>
            <div>{cell.placements.map((placement) => placement.id).join(", ") || "—"}</div>
            <small>भाव {cell.houseNumber}</small>
          </> : ""}
        </div>
      ))}
    </div>
  );
}
