import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { calculateLinearizedLahiriAyanamsha } from "./kundli-calculation";
import { signedAngularDifference } from "./panchang-tithi-boundaries";

export const YOGA_BOUNDARY_ALGORITHM = "geocentric-sidereal-sun-moon-sum-bisection-v1";
const YOGA_SPAN=360/27;
export interface YogaBoundary {
  utcInstant:string;
  localDateTime:string;
  boundarySumDegrees:number;
}
function normalize(value:number):number{return ((value%360)+360)%360;}
function siderealSum(instant:Date):number{
  const sun=calculateGeocentricTropicalLongitude("sun",instant);
  const moon=calculateGeocentricTropicalLongitude("moon",instant);
  return normalize(sun.longitudeDegrees+moon.longitudeDegrees-2*calculateLinearizedLahiriAyanamsha(instant));
}
function localDisplay(instant:Date,timeZone:string):string{
  const parts=new Intl.DateTimeFormat("en-GB",{timeZone,calendar:"gregory",numberingSystem:"latn",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZoneName:"shortOffset"}).formatToParts(instant);
  const values=Object.fromEntries(parts.filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second} ${values.timeZoneName}`;
}
function findBoundary(anchor:Date,anchorSum:number,targetOffset:number,direction:-1|1):Date{
  const valueAt=(instant:Date)=>signedAngularDifference(siderealSum(instant),anchorSum)-targetOffset;
  const atAnchor=valueAt(anchor);
  if(Math.abs(atAnchor)<1e-10)return new Date(anchor);
  let near=new Date(anchor),nearValue=atAnchor,far:Date|null=null,farValue=0;
  const stepMs=3*60*60*1000;
  for(let step=1;step<=16;step++){
    far=new Date(anchor.getTime()+direction*step*stepMs);
    farValue=valueAt(far);
    if((direction<0&&farValue<=0)||(direction>0&&farValue>=0))break;
    near=far;nearValue=farValue;far=null;
  }
  if(!far)throw new RangeError("Could not bracket adjacent yoga boundary within 48 hours.");
  let left=direction<0?far:near,right=direction<0?near:far;
  let leftValue=direction<0?farValue:nearValue;
  while(right.getTime()-left.getTime()>1000){
    const middle=new Date(Math.floor((left.getTime()+right.getTime())/2));
    const middleValue=valueAt(middle);
    if((leftValue<=0&&middleValue<=0)||(leftValue>=0&&middleValue>=0)){left=middle;leftValue=middleValue;}
    else right=middle;
  }
  return new Date(Math.round((left.getTime()+right.getTime())/2));
}
export function calculateYogaBoundaries(instant:Date,timeZone:string){
  if(!(instant instanceof Date)||!Number.isFinite(instant.getTime()))throw new TypeError("A valid instant is required for yoga boundaries.");
  if(typeof timeZone!=="string"||!timeZone.trim())throw new TypeError("An IANA timezone is required.");
  new Intl.DateTimeFormat("en",{timeZone}).format(instant);
  const anchorSum=siderealSum(instant);
  const ordinal=Math.min(27,Math.floor((anchorSum+1e-10)/YOGA_SPAN)+1);
  const startDegrees=(ordinal-1)*YOGA_SPAN;
  const endDegrees=normalize(ordinal*YOGA_SPAN);
  const start=findBoundary(instant,anchorSum,signedAngularDifference(startDegrees,anchorSum),-1);
  const end=findBoundary(instant,anchorSum,signedAngularDifference(endDegrees,anchorSum),1);
  const durationMinutes=(end.getTime()-start.getTime())/60000;
  if(!(durationMinutes>0&&durationMinutes<48*60))throw new RangeError("Yoga duration is outside the supported range.");
  return {
    algorithm:YOGA_BOUNDARY_ALGORITHM,
    ordinal,
    yogaStart:{utcInstant:start.toISOString(),localDateTime:localDisplay(start,timeZone),boundarySumDegrees:normalize(startDegrees)},
    yogaEnd:{utcInstant:end.toISOString(),localDateTime:localDisplay(end,timeZone),boundarySumDegrees:endDegrees},
    durationMinutes,
    limitations:[
      "Research-only yoga transitions use the preliminary linearized Lahiri ayanamsha and geocentric apparent longitudes.",
      "No named-yoga auspiciousness or event suitability judgement is inferred.",
      "Independent ephemeris fixtures and tradition-specific practitioner review remain required.",
    ],
  };
}
