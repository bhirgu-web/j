/**
 * Research-only resolver for the active Vimshottari hierarchy at one instant.
 * Computes only the containing periods instead of materializing the full
 * 59,049-record Prana expansion for a complete 120-year cycle.
 */
import { calculateVimshottariMahadashaPreview } from "./vimshottari-dasha";
import { calculateVimshottariAntardashaPreview } from "./vimshottari-antardasha";
import { calculateVimshottariPratyantardashaPreview } from "./vimshottari-pratyantardasha";
import { calculateVimshottariSookshmaPreview } from "./vimshottari-sookshma";
import { calculateVimshottariPranaPreview } from "./vimshottari-prana";
import type { VimshottariLord } from "./vimshottari-antardasha";

export const VIMSHOTTARI_ACTIVE_PERIODS_ALGORITHM = "vimshottari-active-nested-period-resolver-v1";
export const VIMSHOTTARI_ACTIVE_PERIODS_RELEASE_STATUS = "research_only" as const;
export interface VimshottariActivePeriodsInput {
  birthUtc: string;
  siderealMoonLongitudeDegrees: number;
  atUtc: string;
  yearLengthDays?: number;
}
function parseUtc(value:string,field:string):number {
  if(typeof value!=="string")throw new TypeError(field+" must be a canonical UTC timestamp.");
  const date=new Date(value);
  if(!Number.isFinite(date.getTime())||date.toISOString()!==value)throw new TypeError(field+" must be a canonical UTC timestamp.");
  return date.getTime();
}
function containing<T extends {startUtc:string;endUtc:string}>(periods:readonly T[],at:number,level:string):T {
  const period=periods.find(item=>Date.parse(item.startUtc)<=at&&at<Date.parse(item.endUtc));
  if(!period)throw new RangeError("No active "+level+" period exists at the requested instant.");
  return period;
}
export function calculateVimshottariActivePeriods(input:VimshottariActivePeriodsInput) {
  if(!input)throw new TypeError("Vimshottari active-period input is required.");
  const birth=parseUtc(input.birthUtc,"Birth instant");
  const at=parseUtc(input.atUtc,"Target instant");
  if(at<birth)throw new RangeError("Target instant cannot precede birth.");
  const clipEnd=new Date(at+1).toISOString();
  const mdTimeline=calculateVimshottariMahadashaPreview({
    birthUtc:input.birthUtc,
    siderealMoonLongitudeDegrees:input.siderealMoonLongitudeDegrees,
    yearLengthDays:input.yearLengthDays,
  });
  const mahadasha=containing(mdTimeline.periods,at,"Mahadasha");
  const nestedInput={
    mahadashaLord:mahadasha.lord as VimshottariLord,
    mahadashaStartUtc:mahadasha.theoreticalStartUtc,
    mahadashaEndUtc:mahadasha.theoreticalEndUtc,
    yearLengthDays:mdTimeline.yearLengthDays,
    clipStartUtc:input.atUtc,
    clipEndUtc:clipEnd,
  };
  const antardasha=containing(calculateVimshottariAntardashaPreview(nestedInput).periods,at,"Antardasha");
  const pratyantardasha=containing(calculateVimshottariPratyantardashaPreview(nestedInput).periods,at,"Pratyantardasha");
  const sookshma=containing(calculateVimshottariSookshmaPreview(nestedInput).periods,at,"Sookshma");
  const prana=containing(calculateVimshottariPranaPreview({
    mahadashaLord:mahadasha.lord as VimshottariLord,
    antardashaLord:antardasha.antardashaLord,
    pratyantardashaLord:pratyantardasha.pratyantardashaLord,
    sookshmaLord:sookshma.sookshmaLord,
    sookshmaStartUtc:sookshma.theoreticalStartUtc,
    sookshmaEndUtc:sookshma.theoreticalEndUtc,
    yearLengthDays:mdTimeline.yearLengthDays,
    clipStartUtc:input.atUtc,
    clipEndUtc:clipEnd,
  }).periods,at,"Prana");
  return {
    algorithm:VIMSHOTTARI_ACTIVE_PERIODS_ALGORITHM,
    releaseStatus:VIMSHOTTARI_ACTIVE_PERIODS_RELEASE_STATUS,
    birthUtc:input.birthUtc,
    atUtc:input.atUtc,
    yearLengthDays:mdTimeline.yearLengthDays,
    startingLord:mdTimeline.startingLord,
    active:{
      mahadasha:{...mahadasha,periodStartUtc:mahadasha.startUtc,periodEndUtc:mahadasha.endUtc},
      antardasha:{...antardasha,periodStartUtc:antardasha.theoreticalStartUtc,periodEndUtc:antardasha.theoreticalEndUtc},
      pratyantardasha:{...pratyantardasha,periodStartUtc:pratyantardasha.theoreticalStartUtc,periodEndUtc:pratyantardasha.theoreticalEndUtc},
      sookshma:{...sookshma,periodStartUtc:sookshma.theoreticalStartUtc,periodEndUtc:sookshma.theoreticalEndUtc},
      prana:{...prana,periodStartUtc:prana.theoreticalStartUtc,periodEndUtc:prana.theoreticalEndUtc},
    },
    limitations:[
      "Research-only active-period resolver; does not replace the full date timeline or birth-balance display.",
      "Uses the selected 120-year proportional Vimshottari year convention; calendar rounding and lineage rules require expert validation.",
      "No dasha interpretation, transit synthesis, yoga judgement or remedy is generated.",
    ],
  };
}
