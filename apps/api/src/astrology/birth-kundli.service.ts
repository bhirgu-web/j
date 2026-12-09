import { BadRequestException, Injectable } from "@nestjs/common";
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
  constructor(private readonly locations: BirthLocationService) {}

  async calculate(input: { birthPlaceId?: unknown; localDate?: unknown; localTime?: unknown }) {
    if (typeof input.birthPlaceId !== "string" || !input.birthPlaceId.trim()) {
      throw new BadRequestException("Select a verified birth location.");
    }
    if (typeof input.localDate !== "string" || typeof input.localTime !== "string") {
      throw new BadRequestException("Birth date and local time are required.");
    }

    const persistedPlace = await this.locations.getVerifiedById(input.birthPlaceId) as unknown as PersistedVerifiedPlace;
    const birth = validateBirthDetails({
      localDate: input.localDate,
      localTime: input.localTime,
      resolvedLocation: persistedPlace,
      locationVerificationStatus: persistedPlace.verificationStatus,
    });

    return {
      birth: {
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
      }),
    };
  }
}
