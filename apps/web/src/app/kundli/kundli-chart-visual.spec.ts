import assert from "node:assert/strict";
import test from "node:test";
import { isCompleteLayout } from "./kundli-chart-visual";

type Cell = { cellIndex: number; houseNumber: number; signIndex: number; placements: Array<{id:string}> };
type Layout = { cells: Cell[] };

function northLayout(): Layout {
  return { cells: Array.from({length:12},(_,i)=>({
    cellIndex:i, houseNumber:i+1, signIndex:i, placements:i===0?[{id:"Ascendant"}]:[]
  })) };
}
function southLayout(): Layout {
  const blank = new Set([5,6,9,10]);
  let house = 1;
  return { cells: Array.from({length:16},(_,i)=> blank.has(i)
    ? {cellIndex:i,houseNumber:0,signIndex:-1,placements:[]}
    : {cellIndex:i,houseNumber:house,signIndex:house++-1,placements:[]}) };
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
