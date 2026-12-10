export interface ResolvedBirthTime {
  localDate: string;
  localTime: string;
  timeZone: string;
  utcInstant: string;
  utcOffsetSeconds: number;
  runtimeVersions: { node: string | null; icu: string | null; timeZoneDatabase: string | null };
}

type LocalParts = { year:number; month:number; day:number; hour:number; minute:number; second:number };

function parseLocalParts(date:string,time:string):LocalParts {
  const dateMatch=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch=/^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  if(!dateMatch||!timeMatch)throw new TypeError("Birth date must be YYYY-MM-DD and time must be HH:mm or HH:mm:ss.");
  const parts={year:Number(dateMatch[1]),month:Number(dateMatch[2]),day:Number(dateMatch[3]),hour:Number(timeMatch[1]),minute:Number(timeMatch[2]),second:Number(timeMatch[3]??0)};
  const check=new Date(0);
  check.setUTCFullYear(parts.year,parts.month-1,parts.day);
  check.setUTCHours(parts.hour,parts.minute,parts.second,0);
  if(parts.year<1||check.getUTCFullYear()!==parts.year||check.getUTCMonth()+1!==parts.month||check.getUTCDate()!==parts.day||
     parts.hour>23||parts.minute>59||parts.second>59)throw new TypeError("Birth date or time is not a valid calendar value.");
  return parts;
}

function offsetSecondsAt(epochMs:number,formatter:Intl.DateTimeFormat):number {
  const zone=formatter.formatToParts(new Date(epochMs)).find(part=>part.type==="timeZoneName")?.value;
  if(!zone)throw new RangeError("Unable to resolve timezone offset.");
  if(zone==="GMT"||zone==="UTC")return 0;
  const match=/^GMT([+-])(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(zone);
  if(!match)throw new RangeError("Timezone offset format is not supported by this runtime.");
  const magnitude=Number(match[2])*3600+Number(match[3])*60+Number(match[4]??0);
  return match[1]==="-"?-magnitude:magnitude;
}

function matchesLocal(epochMs:number,expected:LocalParts,formatter:Intl.DateTimeFormat):boolean {
  const values=formatter.formatToParts(new Date(epochMs));
  const part=(type:string)=>Number(values.find(item=>item.type===type)?.value);
  return part("year")===expected.year&&part("month")===expected.month&&part("day")===expected.day&&
    part("hour")===expected.hour&&part("minute")===expected.minute&&part("second")===expected.second;
}

/**
 * Resolves wall-clock birth time using IANA timezone rules.
 * Ambiguous fall-back times and nonexistent spring-forward times are rejected
 * until the user supplies a disambiguating, verified time.
 */
export function resolveBirthTimeToUtc(localDate:string,localTime:string,timeZone:string):ResolvedBirthTime {
  const local=parseLocalParts(localDate,localTime);
  if(typeof timeZone!=="string"||!timeZone.trim())throw new TypeError("An IANA timezone is required.");
  let formatter:Intl.DateTimeFormat;
  try {
    formatter=new Intl.DateTimeFormat("en-GB",{
      timeZone:timeZone.trim(),year:"numeric",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZoneName:"longOffset"
    });
    formatter.format(new Date(0));
  } catch {
    throw new TypeError("A valid IANA timezone is required.");
  }
  const naiveDate=new Date(0);
  naiveDate.setUTCFullYear(local.year,local.month-1,local.day);
  naiveDate.setUTCHours(local.hour,local.minute,local.second,0);
  const naiveUtc=naiveDate.getTime();
  const offsets=new Set<number>();
  for(let delta=-36;delta<=36;delta+=0.5) {
    offsets.add(offsetSecondsAt(naiveUtc+delta*3600000,formatter));
  }
  const candidates=[...offsets].map(offset=>({epochMs:naiveUtc-offset*1000,offsetSeconds:offset}))
    .filter(candidate=>matchesLocal(candidate.epochMs,local,formatter));
  if(candidates.length===0)throw new RangeError("This local birth time does not exist in the selected timezone because of a clock change.");
  if(candidates.length>1)throw new RangeError("This local birth time is ambiguous in the selected timezone. A verified UTC offset or alternate time is required.");
  const candidate=candidates[0];
  return {
    localDate,
    localTime:localTime.length===5?localTime+":00":localTime,
    timeZone:timeZone.trim(),
    utcInstant:new Date(candidate.epochMs).toISOString(),
    utcOffsetSeconds:candidate.offsetSeconds,
    runtimeVersions: {
      node: process.versions.node ?? null,
      icu: process.versions.icu ?? null,
      timeZoneDatabase: process.versions.tz ?? null,
    },
  };
}
