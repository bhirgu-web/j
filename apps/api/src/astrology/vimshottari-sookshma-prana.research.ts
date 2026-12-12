/**
 * Research-only nested Vimshottari Sookshma and Prana timelines.
 * Child periods are proportional subdivisions of their actual parent interval,
 * beginning with the parent lord and following the nine-lord Vimshottari order.
 */
import { calculateVimshottariPratyantardashaPreview } from "./vimshottari-pratyantardasha";
import type { VimshottariLord } from "./vimshottari-antardasha";
import { resolveVimshottariYearLengthDays } from "./vimshottari-conventions";

export const VIMSHOTTARI_SOOKSHMA_PRANA_ALGORITHM = "vimshottari-sookshma-prana-nested-120y-research-v1";
export const VIMSHOTTARI_SOOKSHMA_PRANA_RELEASE_STATUS = "research_only" as const;
const DAY_MS = 86400000;
const LORDS: readonly { lord: VimshottariLord; years: number }[] = [
  {lord:"Ketu",years:7},{lord:"Venus",years:20},{lord:"Sun",years:6},
  {lord:"Moon",years:10},{lord:"Mars",years:7},{lord:"Rahu",years:18},
  {lord:"Jupiter",years:16},{lord:"Saturn",years:19},{lord:"Mercury",years:17},
];
function parseUtc(value: string): number {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) throw new TypeError("Dasha boundaries must be canonical UTC timestamps.");
  return date.getTime();
}
interface ParentPeriod { lord: VimshottariLord; startUtc: string; endUtc: string; theoreticalStartUtc: string; theoreticalEndUtc: string; }
interface ChildPeriod {
  parentLord: VimshottariLord;
  childLord: VimshottariLord;
  theoreticalStartUtc: string;
  theoreticalEndUtc: string;
  startUtc: string;
  endUtc: string;
  fullDurationDays: number;
  visibleDurationDays: number;
}
function subdivide(parent: ParentPeriod, clipStart: number, clipEnd: number): ChildPeriod[] {
  const start = parseUtc(parent.theoreticalStartUtc);
  const end = parseUtc(parent.theoreticalEndUtc);
  if (end <= start) throw new RangeError("Parent dasha period must have positive duration.");
  const parentDays = (end - start) / DAY_MS;
  const startIndex = LORDS.findIndex(item => item.lord === parent.lord);
  if (startIndex < 0) throw new RangeError("Unknown parent Vimshottari lord.");
  let cursor = start;
  const children: ChildPeriod[] = [];
  for (let offset = 0; offset < LORDS.length; offset++) {
    const lord = LORDS[(startIndex + offset) % LORDS.length];
    const next = offset === LORDS.length - 1 ? end : cursor + parentDays * lord.years / 120 * DAY_MS;
    const visibleStart = Math.max(cursor, clipStart);
    const visibleEnd = Math.min(next, clipEnd);
    if (visibleEnd > visibleStart) children.push({
      parentLord: parent.lord,
      childLord: lord.lord,
      theoreticalStartUtc: new Date(cursor).toISOString(),
      theoreticalEndUtc: new Date(next).toISOString(),
      startUtc: new Date(visibleStart).toISOString(),
      endUtc: new Date(visibleEnd).toISOString(),
      fullDurationDays: (next - cursor) / DAY_MS,
      visibleDurationDays: (visibleEnd - visibleStart) / DAY_MS,
    });
    cursor = next;
  }
  return children;
}
export interface VimshottariSookshmaPranaInput {
  mahadashaLord: VimshottariLord;
  mahadashaStartUtc: string;
  mahadashaEndUtc: string;
  clipStartUtc?: string;
  clipEndUtc?: string;
  yearLengthDays?: number;
}
export function calculateVimshottariSookshmaPranaPreview(input: VimshottariSookshmaPranaInput) {
  if (!input) throw new TypeError("A full Mahadasha input is required.");
  const yearLengthDays = resolveVimshottariYearLengthDays(input.yearLengthDays);
  const mdStart = parseUtc(input.mahadashaStartUtc);
  const mdEnd = parseUtc(input.mahadashaEndUtc);
  if (mdEnd <= mdStart) throw new RangeError("Mahadasha end must be after start.");
  const clipStart = input.clipStartUtc ? parseUtc(input.clipStartUtc) : mdStart;
  const clipEnd = input.clipEndUtc ? parseUtc(input.clipEndUtc) : mdEnd;
  if (clipEnd <= clipStart) throw new RangeError("Clip end must be after clip start.");
  const pratyantardashas = calculateVimshottariPratyantardashaPreview(input).periods;
  const sookshma: Array<ChildPeriod & { mahadashaLord: VimshottariLord; antardashaLord: VimshottariLord; pratyantardashaLord: VimshottariLord }> = [];
  const prana: Array<ChildPeriod & { mahadashaLord: VimshottariLord; antardashaLord: VimshottariLord; pratyantardashaLord: VimshottariLord; sookshmaLord: VimshottariLord }> = [];
  for (const pd of pratyantardashas) {
    const pdParent = {
      lord: pd.pratyantardashaLord,
      startUtc: pd.startUtc,
      endUtc: pd.endUtc,
      theoreticalStartUtc: pd.theoreticalStartUtc,
      theoreticalEndUtc: pd.theoreticalEndUtc,
    };
    const sdPeriods = subdivide(pdParent, clipStart, clipEnd);
    for (const sd of sdPeriods) {
      const row = {
        ...sd,
        mahadashaLord: pd.mahadashaLord,
        antardashaLord: pd.antardashaLord,
        pratyantardashaLord: pd.pratyantardashaLord,
        sookshmaLord: sd.childLord,
      };
      sookshma.push(row);
      const pranaParent = {
        lord: sd.childLord,
        startUtc: sd.startUtc,
        endUtc: sd.endUtc,
        theoreticalStartUtc: sd.theoreticalStartUtc,
        theoreticalEndUtc: sd.theoreticalEndUtc,
      };
      for (const pr of subdivide(pranaParent, clipStart, clipEnd)) {
        prana.push({
          ...pr,
          mahadashaLord: pd.mahadashaLord,
          antardashaLord: pd.antardashaLord,
          pratyantardashaLord: pd.pratyantardashaLord,
          sookshmaLord: sd.childLord,
        });
      }
    }
  }
  return {
    algorithm: VIMSHOTTARI_SOOKSHMA_PRANA_ALGORITHM,
    releaseStatus: VIMSHOTTARI_SOOKSHMA_PRANA_RELEASE_STATUS,
    mahadashaLord: input.mahadashaLord,
    yearLengthDays,
    sookshma,
    prana,
    limitations: [
      "Research-only proportional nested period arithmetic; no customer-facing prediction is enabled.",
      "Requires the full theoretical Mahadasha interval and a declared year-length convention.",
      "Uses nested 120-year Vimshottari proportions; traditional rounding and regional date conventions require independent validation.",
      "No interpretation, transit synthesis, or remedial rules are included.",
    ],
  };
}
