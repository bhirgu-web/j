import { BadRequestException, Controller, ForbiddenException, Get, HttpException, HttpStatus, Query, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { DatabaseService } from "../database/database.service";
import { BirthLocationService } from "./birth-location.service";
import { calculatePanchangAtLocalSunrise } from "./panchang-sunrise";
import { calculateLocalSunrise } from "./local-sunrise";
import { calculatePanchangLimbTransitionsBetween } from "./panchang-limb-boundaries";
import { calculateTithiTransitionsBetween } from "./panchang-tithi-boundaries";

type VerifiedPanchangPlace = {
  timeZone: string;
  latitude: number | string;
  longitude: number | string;
  elevationMeters: number | string | null;
};

/**
 * Customer-safe staging preview. It remains fail-closed until the research
 * profile has been deliberately enabled in an isolated environment.
 * Preview quota is shared with Kundli: at most 20 calculations per customer
 * in a rolling 15-minute window.
 */
@Controller("panchang")
@UseGuards(CustomerAuthGuard)
export class CustomerPanchangController {
  constructor(
    private readonly locations: BirthLocationService,
    private readonly database: DatabaseService,
  ) {}

  @Get("preview")
  async preview(
    @Req() request: { customerUser: { id: string } },
    @Query("birthPlaceId") birthPlaceId?: string,
    @Query("localDate") localDate?: string,
  ) {
    if (process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED !== "true") {
      throw new ForbiddenException("Panchang research preview is disabled.");
    }
    if (typeof birthPlaceId !== "string" || !birthPlaceId.trim()) {
      throw new BadRequestException("Select a verified location.");
    }
    if (typeof localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
      throw new BadRequestException("localDate must use YYYY-MM-DD format.");
    }
    const date = new Date(`${localDate}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== localDate) {
      throw new BadRequestException("localDate must be a valid calendar date.");
    }
    const place = await this.locations.getVerifiedById(birthPlaceId) as unknown as VerifiedPanchangPlace;
    const elevationMeters = place.elevationMeters == null ? Number.NaN : Number(place.elevationMeters);
    if (
      !place.timeZone ||
      !Number.isFinite(Number(place.latitude)) ||
      !Number.isFinite(Number(place.longitude)) ||
      !Number.isFinite(elevationMeters) ||
      elevationMeters < -500 ||
      elevationMeters > 10000
    ) {
      throw new BadRequestException("The selected verified location has incomplete or invalid astronomical coordinates/elevation.");
    }

    // Atomic per-customer quota. Reuses the existing Kundli preview quota table,
    // so both expensive calculation endpoints share one 20/15-minute budget.
    const quota = await this.database.query<{ request_count: number }>(
      "INSERT INTO kundli_preview_rate_limits (user_id, window_started_at, request_count) VALUES ($1, now(), 1) " +
      "ON CONFLICT (user_id) DO UPDATE SET " +
      "window_started_at = CASE WHEN kundli_preview_rate_limits.window_started_at <= now() - interval '15 minutes' THEN now() ELSE kundli_preview_rate_limits.window_started_at END, " +
      "request_count = CASE WHEN kundli_preview_rate_limits.window_started_at <= now() - interval '15 minutes' THEN 1 ELSE kundli_preview_rate_limits.request_count + 1 END " +
      "WHERE kundli_preview_rate_limits.window_started_at <= now() - interval '15 minutes' OR kundli_preview_rate_limits.request_count < 20 " +
      "RETURNING request_count",
      [request.customerUser.id],
    );
    if (!quota.rows[0]) {
      throw new HttpException("Panchang/Kundli preview limit reached. Please try again after 15 minutes.", HttpStatus.TOO_MANY_REQUESTS);
    }

    const sunriseInput = {
      localDate,
      timeZone: place.timeZone,
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      elevationMeters,
    };
    const preview = calculatePanchangAtLocalSunrise(sunriseInput);
    if (!preview.sunrise) {
      return {
        ...preview,
        limbTransitions: null,
        limitations: [...preview.limitations, "Sunrise-to-sunrise Karana, Yoga and Nakshatra timelines are unavailable because sunrise was not found."],
        releaseStatus: "research_only" as const,
      };
    }

    // A local Hindu day is represented by the half-open interval from this
    // civil date's sunrise to the following civil date's sunrise.
    const nextDate = new Date(`${localDate}T12:00:00.000Z`);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    const nextLocalDate = nextDate.toISOString().slice(0, 10);
    const nextSunrise = calculateLocalSunrise({ ...sunriseInput, localDate: nextLocalDate });
    const intervalMs = nextSunrise
      ? new Date(nextSunrise.utcInstant).getTime() - new Date(preview.sunrise.utcInstant).getTime()
      : 0;

    if (!nextSunrise || !(intervalMs > 0 && intervalMs <= 48 * 60 * 60 * 1000)) {
      return {
        ...preview,
        limbTransitions: null,
        limitations: [...preview.limitations, "The next local sunrise is unavailable or outside the supported 48-hour interval; limb transition timelines are omitted."],
        releaseStatus: "research_only" as const,
      };
    }

    const start = new Date(preview.sunrise.utcInstant);
    const end = new Date(nextSunrise.utcInstant);
    const tithiTransitions = calculateTithiTransitionsBetween(start, end, place.timeZone);
    const limbTransitions = {
      karana: calculatePanchangLimbTransitionsBetween("karana", start, end, place.timeZone),
      yoga: calculatePanchangLimbTransitionsBetween("yoga", start, end, place.timeZone),
      nakshatra: calculatePanchangLimbTransitionsBetween("nakshatra", start, end, place.timeZone),
    };

    return {
      ...preview,
      nextSunrise,
      tithiTransitions,
      limbTransitions,
      releaseStatus: "research_only" as const,
    };
  }
}
