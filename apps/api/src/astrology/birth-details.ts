import { ResolvedBirthTime,resolveBirthTimeToUtc } from "./birth-time";

export type BirthPlaceSource = "geocoder_selected_result" | "manual_coordinates" | "verified_reference";

export interface ValidatedBirthDetails {
  localDate:string;
  localTime:string;
  timeZone:string;
  utcInstant:string;
  utcOffsetSeconds:number;
  placeLabel:string;
  latitude:number;
  longitude:number;
  elevationMeters:number;
  placeSource:BirthPlaceSource;
  sourceReference:string;
}

export function validateBirthDetails(input:{
  localDate?:unknown;
  localTime?:unknown;
  timeZone?:unknown;
  placeLabel?:unknown;
  latitude?:unknown;
  longitude?:unknown;
  elevationMeters?:unknown;
  placeSource?:unknown;
  sourceReference?:unknown;
}):ValidatedBirthDetails {
  if(typeof input.localDate!=="string"||typeof input.localTime!=="string"||typeof input.timeZone!=="string")
    throw new TypeError("Birth date, local time and IANA timezone are required.");
  if(typeof input.placeLabel!=="string"||input.placeLabel.trim().length<2||input.placeLabel.trim().length>160)
    throw new TypeError("Select a named birth location.");
  if(typeof input.latitude!=="number"||!Number.isFinite(input.latitude)||input.latitude< -90||input.latitude>90)
    throw new TypeError("Latitude must be between -90 and 90 degrees.");
  if(typeof input.longitude!=="number"||!Number.isFinite(input.longitude)||input.longitude< -180||input.longitude>180)
    throw new TypeError("Longitude must be between -180 and 180 degrees.");
  if(typeof input.elevationMeters!=="number"||!Number.isFinite(input.elevationMeters)||input.elevationMeters< -500||input.elevationMeters>9000)
    throw new TypeError("Elevation must be a valid value between -500 and 9000 metres.");
  const sources:BirthPlaceSource[]=["geocoder_selected_result","manual_coordinates","verified_reference"];
  if(typeof input.placeSource!=="string"||!sources.includes(input.placeSource as BirthPlaceSource))
    throw new TypeError("Birth location source must be recorded.");
  if(typeof input.sourceReference!=="string"||input.sourceReference.trim().length<2||input.sourceReference.length>300)
    throw new TypeError("A source reference for the selected birth location is required.");
  const time:ResolvedBirthTime=resolveBirthTimeToUtc(input.localDate,input.localTime,input.timeZone);
  return {
    localDate:time.localDate,
    localTime:time.localTime,
    timeZone:time.timeZone,
    utcInstant:time.utcInstant,
    utcOffsetSeconds:time.utcOffsetSeconds,
    placeLabel:input.placeLabel.trim(),
    latitude:input.latitude,
    longitude:input.longitude,
    elevationMeters:input.elevationMeters,
    placeSource:input.placeSource as BirthPlaceSource,
    sourceReference:input.sourceReference.trim()
  };
}
