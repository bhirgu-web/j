import { BadRequestException, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import { BirthLocationService } from "./birth-location.service";
import { validateBirthDetails } from "./birth-details";
import { calculateKundliResearchPreview } from "./kundli-calculation";
import { ResolvedBirthLocationInput } from "./location";

type PersistedVerifiedPlace = ResolvedBirthLocationInput & {
  id: string;
  verificationStatus: "verified";
  displayLabel: string;
};

/**
 * Server-side orchestration boundary: callers provide only a persisted place
 * ID and local wall-clock birth time. Coordinates, timezone and verification
 * status are always loaded from the verified reference table.
 */
@Injectable()
export class BirthKundliService {
  constructor(private readonly locations: BirthLocationService, private readonly database: DatabaseService) {}

  async calculate(userId: string, input: { birthPlaceId?: unknown; jatakName?: unknown; localDate?: unknown; localTime?: unknown }) {
    if (typeof input.birthPlaceId !== "string" || !input.birthPlaceId.trim()) {
      throw new BadRequestException("Select a verified birth location.");
    }
    if (typeof input.jatakName !== "string" || input.jatakName.trim().length < 1 || input.jatakName.trim().length > 100) {
      throw new BadRequestException("A jatak name between 1 and 100 characters is required.");
    }
    if (typeof input.localDate !== "string" || typeof input.localTime !== "string") {
      throw new BadRequestException("Birth date and local time are required.");
    }

    // Resolve and validate before charging the customer's preview quota.
    const persistedPlace = await this.locations.getVerifiedById(input.birthPlaceId) as unknown as PersistedVerifiedPlace;
    const birth = validateBirthDetails({
      localDate: input.localDate,
      localTime: input.localTime,
      resolvedLocation: persistedPlace,
      locationVerificationStatus: persistedPlace.verificationStatus,
    });

    const limit = await this.database.query<{ request_count: number }>(
      "INSERT INTO kundli_preview_rate_limits (user_id, window_started_at, request_count) VALUES ($1, now(), 1) " +
      "ON CONFLICT (user_id) DO UPDATE SET " +
      "window_started_at = CASE WHEN kundli_preview_rate_limits.window_started_at <= now() - interval '15 minutes' THEN now() ELSE kundli_preview_rate_limits.window_started_at END, " +
      "request_count = CASE WHEN kundli_preview_rate_limits.window_started_at <= now() - interval '15 minutes' THEN 1 ELSE kundli_preview_rate_limits.request_count + 1 END " +
      "WHERE kundli_preview_rate_limits.window_started_at <= now() - interval '15 minutes' OR kundli_preview_rate_limits.request_count < 20 " +
      "RETURNING request_count",
      [userId],
    );
    if (!limit.rows[0]) throw new HttpException("Kundli preview limit reached. Please try again after 15 minutes.", HttpStatus.TOO_MANY_REQUESTS);

    return {
      releaseStatus: "research_only" as const,
      birth: {
        jatakName: input.jatakName.trim(),
        localDate: birth.localDate,
        localTime: birth.localTime,
        timeZone: birth.timeZone,
        utcInstant: birth.utcInstant,
        utcOffsetSeconds: birth.utcOffsetSeconds,
        place: {
          id: persistedPlace.id,
          displayLabel: persistedPlace.displayLabel,
          latitude: birth.place.latitude,
          longitude: birth.place.longitude,
          elevationMeters: birth.place.elevationMeters,
        },
      },
      kundli: calculateKundliResearchPreview({
        utcInstant: birth.utcInstant,
        latitude: birth.place.latitude,
        longitude: birth.place.longitude,
        runtimeVersions: birth.runtimeVersions,
      }),
    };
  }
}
