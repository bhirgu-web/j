import { EphemerisBody,calculateGeocentricTropicalLongitude } from "./astronomy-engine.provider";

export type ApparentMotionStatus = "direct" | "retrograde" | "stationary";

export interface ApparentMotion {
  body:EphemerisBody;
  dailyMotionDegrees:number;
  status:ApparentMotionStatus;
  sampleSpanDays:number;
  stationThresholdDegreesPerDay:number;
}

const STATION_THRESHOLD=0.0001;

export function classifyApparentMotion(dailyMotionDegrees:number):ApparentMotionStatus {\n  if(!Number.isFinite(dailyMotionDegrees))throw new TypeError("Daily motion must be finite.");\n  return Math.abs(dailyMotionDegrees)<=STATION_THRESHOLD\n    ?"stationary":dailyMotionDegrees<0?"retrograde":"direct";\n}\n\nfunction signedAngularDifference(after:number,before:number):number {
  return ((after-before+540)%360)-180;
}

/**
 * Estimates apparent geocentric longitude speed by symmetric finite difference.
 * The output is a kinematic classification, not a tradition-specific interpretation.
 */
export function calculateApparentMotion(body:EphemerisBody,instant:Date):ApparentMotion {
  if(!(instant instanceof Date)||!Number.isFinite(instant.getTime()))throw new TypeError("A valid UTC Date instant is required.");
  const halfDayMs=12*60*60*1000;
  const before=calculateGeocentricTropicalLongitude(body,new Date(instant.getTime()-halfDayMs));
  const after=calculateGeocentricTropicalLongitude(body,new Date(instant.getTime()+halfDayMs));
  const dailyMotionDegrees=signedAngularDifference(after.longitudeDegrees,before.longitudeDegrees);
  if(!Number.isFinite(dailyMotionDegrees))throw new Error("Apparent motion could not be calculated.");
  const status:ApparentMotionStatus=Math.abs(dailyMotionDegrees)<=STATION_THRESHOLD
    ?"stationary":dailyMotionDegrees<0?"retrograde":"direct";
  return {body,dailyMotionDegrees,status,sampleSpanDays:1,stationThresholdDegreesPerDay:STATION_THRESHOLD};
}

export interface DegreesMinutesSeconds {
  sign:"+"|"-";
  degrees:number;
  minutes:number;
  seconds:number;
}

export function toDegreesMinutesSeconds(angleDegrees:number):DegreesMinutesSeconds {
  if(!Number.isFinite(angleDegrees))throw new TypeError("Angle must be finite.");
  const sign=angleDegrees<0?"-":"+";
  let totalArcSeconds=Math.round(Math.abs(angleDegrees)*3600);
  const degrees=Math.floor(totalArcSeconds/3600);
  totalArcSeconds-=degrees*3600;
  const minutes=Math.floor(totalArcSeconds/60);
  const seconds=totalArcSeconds-minutes*60;
  return {sign,degrees,minutes,seconds};
}
