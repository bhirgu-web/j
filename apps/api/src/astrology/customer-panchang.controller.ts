import { BadRequestException, Controller, ForbiddenException, Get, Query } from "@nestjs/common";
import { BirthLocationService } from "./birth-location.service";
import { calculatePanchangAtLocalSunrise } from "./panchang-sunrise";

/**
 * Customer-safe staging preview. It remains fail-closed until the research
 * profile has been deliberately enabled in an isolated environment.
 */
@Controller("panchang")
export class CustomerPanchangController {
  constructor(private readonly locations: BirthLocationService) {}

  @Get("preview")
  async preview(@Query("birthPlaceId") birthPlaceId?: string, @Query("localDate") localDate?: string) {
    if (process.env.PANCHANG_RESEARCH_PREVIEW_ENABLED !== "true") {
      throw new ForbiddenException("Panchang research preview is disabled.");
    }
    if (typeof birthPlaceId !== "string" || !birthPlaceId.trim()) {
      throw new BadRequestException("Select a verified location.");
    }
    if (typeof localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
      throw new BadRequestException("localDate must use YYYY-MM-DD format.");
    }
    const place = await this.locations.getVerifiedById(birthPlaceId);
    return calculatePanchangAtLocalSunrise({
      localDate,
      timeZone: place.timeZone,
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      elevationMeters: place.elevationMeters == null ? 0 : Number(place.elevationMeters),
    });
  }
}
