import { calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";
import { classifyKarana } from "./panchang-classifiers";
import { signedAngularDifference } from "./panchang-tithi-boundaries";

export const KARANA_BOUNDARY_ALGORITHM = "geocentric-elongation-six-degree-bisection-v1";
export interface KaranaBoundary {
  utcInstant: string;
  localDateTime: string;
  boundaryElongationDegrees: number;
}
export interface KaranaBoundaryResult {
  algorithm: typeof KARANA_BOUNDARY_ALGORITHM;
  karanaStart: KaranaBoundary;
  karanaEnd: KaranaBoundary;
  durationMinutes: number;
  ordinal: number;
  name: string;
}
function normalize(value: number): number {
  return ((value % 360) + 360) % 360;
}
function elongationAt(instant: Date): number {
  const sun = calculateGeocentricTropicalLongitude("sun",instant);
  const moon = calculateGeocentricTropicalLongitude("moon",instant);
  return normalize(moon.longitudeDegrees-sun.longitudeDegrees);
}
function localDisplay(instant: Date,timeZone: string): string {
  const parts=new Intl.DateTimeFormat("en-GB",{
    timeZone,calendar:"gregory",numberingSystem:"latn",year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZoneName:"shortOffset",
  }).formatToParts(instant);
  const values=Object.fromEntries(parts.filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
  return `${values.year}-${values.month}-${values.day} ${values.hour}:${values.minute}:${values.second} ${values.timeZoneName}`;
}
function findBoundary(anchor: Date,anchorElongation: number,targetOffset: number,direction:-1|1):Date {
  const valueAt=(instant:Date)=>signedAngularDifference(elongationAt(instant),anchorElongation)-targetOffset;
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
  if(!far)throw new RangeError("Could not bracket adjacent karana boundary within 48 hours.");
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
export function calculateKaranaBoundaries(instant:Date,timeZone:string):KaranaBoundaryResult {
  if(!(instant instanceof Date)||!Number.isFinite(instant.getTime()))throw new TypeError("A valid instant is required for karana boundaries.");
  if(typeof timeZone!=="string"||!timeZone.trim())throw new TypeError("An IANA timezone is required.");
  new Intl.DateTimeFormat("en",{timeZone}).format(instant);
  const anchor=elongationAt(instant);
  const karana=classifyKarana(anchor);
  const startDegrees=(karana.ordinal-1)*6;
  const endDegrees=normalize(startDegrees+6);
  const startOffset=signedAngularDifference(startDegrees,anchor);
  const endOffset=signedAngularDifference(endDegrees,anchor);
  const start=findBoundary(instant,anchor,startOffset,-1);
  const end=findBoundary(instant,anchor,endOffset,1);
  const durationMinutes=(end.getTime()-start.getTime())/60000;
  if(!(durationMinutes>0&&durationMinutes<48*60))throw new RangeError("Karana duration is outside the supported range.");
  return {
    algorithm:KARANA_BOUNDARY_ALGORITHM,
    karanaStart:{utcInstant:start.toISOString(),localDateTime:localDisplay(start,timeZone),boundaryElongationDegrees:normalize(startDegrees)},
    karanaEnd:{utcInstant:end.toISOString(),localDateTime:localDisplay(end,timeZone),boundaryElongationDegrees:endDegrees},
    durationMinutes,ordinal:karana.ordinal,name:karana.name,
  };
}
