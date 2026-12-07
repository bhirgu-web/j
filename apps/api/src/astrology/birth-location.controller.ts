import { BadRequestException, Controller, Get, Param, Query } from "@nestjs/common";
import { BirthLocationService } from "./birth-location.service";

@Controller("locations/birth")
export class BirthLocationController {
  constructor(private readonly locations: BirthLocationService) {}

  @Get("search")
  search(@Query("q") q?: string, @Query("countryCode") countryCode?: string,
         @Query("district") district?: string, @Query("limit") limit?: string) {
    return this.locations.search({ q, countryCode, district, limit });
  }

  @Get(":id")
  getSelected(@Param("id") id: string) {
    if (typeof id !== "string") throw new BadRequestException("Selected place ID is required.");
    return this.locations.getVerifiedById(id);
  }
}
