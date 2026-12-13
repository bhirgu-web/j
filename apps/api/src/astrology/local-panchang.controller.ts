import { BadRequestException, Controller, Get, HttpException, Query } from "@nestjs/common";
import { calculateLocalPanchangDayPreview } from "./local-panchang-day.preview";
import { calculateLocalPanchangMonthPreview } from "./local-panchang-month.preview";
import { BirthLocationService } from "./birth-location.service";

export interface LocalPanchangQuery {
  localDate: string;
  timeZone: string;
  latitude: number;
  longitude: number;
  elevationMeters?: number;
  includeAllDayTransitions?: boolean;
}

export function validateLocalPanchangQuery(query: Record<string, unknown>): LocalPanchangQuery {
  if (!query || typeof query !== "object") throw new TypeError("Panchang query is required.");
  const localDate = query.localDate;
  const timeZone = query.timeZone;
  const latitudeRaw = query.latitude;
  const longitudeRaw = query.longitude;
  if ((typeof latitudeRaw !== "string" && typeof latitudeRaw !== "number") || String(latitudeRaw).trim() === "") {
    throw new TypeError("latitude is required.");
  }
  if ((typeof longitudeRaw !== "string" && typeof longitudeRaw !== "number") || String(longitudeRaw).trim() === "") {
    throw new TypeError("longitude is required.");
  }
  const latitude = Number(latitudeRaw);
  const longitude = Number(longitudeRaw);
  const transitionsRaw = query.includeAllDayTransitions;
  if (transitionsRaw !== undefined && transitionsRaw !== "true" && transitionsRaw !== "false" && transitionsRaw !== true && transitionsRaw !== false) {
    throw new TypeError("includeAllDayTransitions must be true or false when supplied.");
  }
  const includeAllDayTransitions = transitionsRaw === true || transitionsRaw === "true";
  const elevationRaw = query.elevationMeters;
  const elevationMeters = elevationRaw === undefined || elevationRaw === null || String(elevationRaw).trim() === "" ? undefined : Number(elevationRaw);
  if (typeof localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
    throw new TypeError("localDate must be an ISO calendar date.");
  }
  const [year, month, day] = localDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new TypeError("localDate must be a real calendar date.");
  }
  if (typeof timeZone !== "string" || timeZone.length < 1 || timeZone.length > 128) {
    throw new TypeError("timeZone must be a valid IANA timezone.");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone }).format(new Date("2026-01-01T00:00:00Z"));
  } catch {
    throw new TypeError("timeZone must be a valid IANA timezone.");
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError("latitude must be between -90 and 90.");
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new RangeError("longitude must be between -180 and 180.");
  }
  if (elevationMeters !== undefined && (!Number.isFinite(elevationMeters) || elevationMeters < -500 || elevationMeters > 9000)) {
    throw new RangeError("elevationMeters must be between -500 and 9000 when supplied.");
  }
  return { localDate, timeZone, latitude, longitude, ...(elevationMeters === undefined ? {} : { elevationMeters }), ...(includeAllDayTransitions ? { includeAllDayTransitions: true } : {}) };
}


export function validateLocalPanchangMonthQuery(query: Record<string, unknown>) {
  if (!query || typeof query !== "object") throw new TypeError("Panchang month query is required.");
  const yearRaw = query.year;
  const monthRaw = query.month;
  if ((typeof yearRaw !== "string" && typeof yearRaw !== "number") || String(yearRaw).trim() === "") {
    throw new TypeError("year is required.");
  }
  if ((typeof monthRaw !== "string" && typeof monthRaw !== "number") || String(monthRaw).trim() === "") {
    throw new TypeError("month is required.");
  }
  const year = Number(yearRaw);
  const month = Number(monthRaw);
  if (!Number.isInteger(year) || year < 1900 || year > 2100) throw new RangeError("year must be an integer from 1900 through 2100.");
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError("month must be an integer from 1 through 12.");
  const location = validateLocalPanchangQuery({
    localDate: Number.isInteger(year) && Number.isInteger(month)
      ? `${year}-${String(month).padStart(2, "0")}-01`
      : "",
    timeZone: query.timeZone,
    latitude: query.latitude,
    longitude: query.longitude,
    elevationMeters: query.elevationMeters,
  });
  return { ...location, year, month };
}

export function validateVerifiedPlaceId(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new TypeError("A selected verified placeId is required.");
  }
  return value;
}

@Controller("panchang")
export class LocalPanchangController {
  constructor(private readonly locations: BirthLocationService) {}

  private async resolveLocation(query: Record<string, unknown>) {
    const place = await this.locations.getVerifiedById(validateVerifiedPlaceId(query.placeId)) as unknown as { timeZone: string; latitude: number | string; longitude: number | string; elevationMeters?: number | string | null };
    return {
      timeZone: place.timeZone,
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      ...(place.elevationMeters === null || place.elevationMeters === undefined ? {} : { elevationMeters: Number(place.elevationMeters) }),
    };
  }

  @Get("local/month-preview")
  async monthPreview(@Query() query: Record<string, unknown>) {
    try {
      const location = await this.resolveLocation(query);
      const input = validateLocalPanchangMonthQuery({ year: query.year, month: query.month, ...location });
      return calculateLocalPanchangMonthPreview(input);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new BadRequestException(error instanceof Error ? error.message : "Invalid Panchang month query.");
    }
  }

  @Get("local/day-preview")
  async dayPreview(@Query() query: Record<string, unknown>) {
    try {
      const location = await this.resolveLocation(query);
      const input = validateLocalPanchangQuery({ localDate: query.localDate, ...location, includeAllDayTransitions: query.includeAllDayTransitions });
      return calculateLocalPanchangDayPreview(input);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new BadRequestException(error instanceof Error ? error.message : "Invalid Panchang query.");
    }
  }
}
