import assert from "node:assert/strict";
import test from "node:test";
import KundliChartVisual, { isCompleteLayout } from "./kundli-chart-visual";

type Cell = { cellIndex: number; houseNumber: number; signIndex: number; placements: Array<{id:string}> };
type Layout = { ascendantSignIndex: number; cells: Cell[] };

function northLayout(): Layout {
  return { ascendantSignIndex:0, cells: Array.from({length:12},(_,i)=>({
    cellIndex:i, houseNumber:i+1, signIndex:i, placements:i===0?[{id:"Ascendant"}]:[]
  })) };
}
function southLayout(): Layout {
  const blank = new Set([5,6,9,10]);
  const signCell = [1,2,3,7,11,15,14,13,12,8,4,0];
  const cellSign = new Map(signCell.map((cellIndex, signIndex) => [cellIndex, signIndex]));
  return { ascendantSignIndex:0, cells: Array.from({length:16},(_,i)=> blank.has(i)
    ? {cellIndex:i,houseNumber:0,signIndex:-1,placements:[]}
    : {cellIndex:i,houseNumber:(cellSign.get(i) as number)+1,signIndex:cellSign.get(i) as number,placements:[]}) };
}
test("accepts a complete North Indian layout",()=>assert.equal(isCompleteLayout(northLayout(),"northIndian"),true));
test("accepts a complete South Indian layout with four blank cells",()=>assert.equal(isCompleteLayout(southLayout(),"southIndian"),true));
test("rejects an unknown runtime chart style",()=>assert.equal(isCompleteLayout(northLayout(),"unknown" as "northIndian"),false));
test("rejects null and malformed layout containers without throwing",()=>{
  assert.equal(isCompleteLayout(null as unknown as Layout,"northIndian"),false);
  assert.equal(isCompleteLayout({cells:null} as unknown as Layout,"northIndian"),false);
});
test("rejects missing or extra cells",()=>{
  const short=northLayout(); short.cells.pop();
  const long=northLayout(); long.cells.push({cellIndex:12,houseNumber:1,signIndex:0,placements:[]});
  assert.equal(isCompleteLayout(short,"northIndian"),false);
  assert.equal(isCompleteLayout(long,"northIndian"),false);
});
test("rejects shuffled cell indexes",()=>{
  const layout=northLayout(); [layout.cells[0],layout.cells[1]]=[layout.cells[1],layout.cells[0]];
  assert.equal(isCompleteLayout(layout,"northIndian"),false);
});
test("rejects duplicate house and sign assignments",()=>{
  const duplicateHouse=northLayout(); duplicateHouse.cells[1].houseNumber=1;
  const duplicateSign=northLayout(); duplicateSign.cells[1].signIndex=0;
  assert.equal(isCompleteLayout(duplicateHouse,"northIndian"),false);
  assert.equal(isCompleteLayout(duplicateSign,"northIndian"),false);
});
test("rejects a unique but incorrect ascendant-to-house sign mapping",()=>{
  const layout=northLayout(); layout.cells[1].signIndex=4;
  assert.equal(isCompleteLayout(layout,"northIndian"),false);
});
test("rejects duplicate placement identities ignoring case and whitespace",()=>{
  const layout=northLayout(); layout.cells[1].placements=[{id:" ascendant "}];
  assert.equal(isCompleteLayout(layout,"northIndian"),false);
});
test("rejects placements inside South Indian blank cells",()=>{
  const layout=southLayout(); layout.cells[5].placements=[{id:"Moon"}];
  assert.equal(isCompleteLayout(layout,"southIndian"),false);
});
test("rejects empty placement identifiers",()=>{
  const layout=northLayout(); layout.cells[0].placements=[{id:"  "}];
  assert.equal(isCompleteLayout(layout,"northIndian"),false);
});


const signNames = ["मेष","वृषभ","मिथुन","कर्क","सिंह","कन्या","तुला","वृश्चिक","धनु","मकर","कुम्भ","मीन"];

type RenderNode = { type?: string | ((props: any) => unknown); props?: { children?: unknown; [key: string]: unknown } };
function collectNodes(node: unknown, type: string, output: RenderNode[] = []): RenderNode[] {
  if (Array.isArray(node)) { for (const child of node) collectNodes(child, type, output); return output; }
  if (!node || typeof node !== "object") return output;
  const element = node as RenderNode;
  if (element.type === type) output.push(element);
  collectNodes(element.props?.children, type, output);
  return output;
}
function renderedText(node: unknown): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(renderedText).join("");
  if (typeof node === "object") return renderedText((node as RenderNode).props?.children);
  return "";
}

test("North Indian chart renders all twelve traditional regions and their labels", () => {
  const tree = KundliChartVisual({ layout: northLayout(), chartStyle: "northIndian", division: "1", signNames });
  assert.equal(collectNodes(tree, "polygon").length, 12);
  const svg = collectNodes(tree, "svg")[0];
  assert.ok(svg);
  assert.match(String(svg.props?.["aria-label"]), /उत्तर भारतीय हीरे के आकार का बारह भाव कुंडली चार्ट/);
  const textNodes = collectNodes(tree, "text").map((node) => renderedText(node));
  assert.ok(textNodes.some((value) => value.includes("मेष")));
  assert.ok(textNodes.some((value) => value.includes("Ascendant")));
});

test("South Indian chart renders all sixteen cells and twelve occupied signs", () => {
  const tree = KundliChartVisual({ layout: southLayout(), chartStyle: "southIndian", division: "9", signNames });
  assert.equal(Array.isArray((tree as RenderNode).props?.children) ? ((tree as RenderNode).props?.children as unknown[]).length : 0, 16);
  const text = renderedText(tree);
  assert.equal((text.match(/भाव /g) ?? []).length, 12);
  assert.match(String((tree as RenderNode).props?.["aria-label"]), /दक्षिण भारतीय जन्म कुंडली/);
  assert.match(text, /मीन/);
});


test("malformed chart data renders the safe fallback instead of throwing", () => {
  const tree = KundliChartVisual({
    layout: { ascendantSignIndex: 0, cells: [] },
    chartStyle: "northIndian",
    division: "1",
    signNames,
  });
  assert.match(renderedText(tree), /कुंडली चार्ट का डेटा अधूरा या असंगत है/);
});
