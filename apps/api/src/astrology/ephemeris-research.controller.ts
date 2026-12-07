import { Body, Controller, Get, Post, Query, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { ProfessionalPermissionGuard } from "../auth/professional-permission.guard";
import { SuperAdminAuthGuard } from "../auth/super-admin-auth.guard";
import { SuperAdminGuard } from "../auth/super-admin.guard";
import { EphemerisResearchService } from "./ephemeris-research.service";

@Controller("pandit/research/ephemeris")
@UseGuards(PanditAuthGuard, ProfessionalPermissionGuard)
export class PanditEphemerisResearchController {
  constructor(private readonly research: EphemerisResearchService) {}
  @Get("sources") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  sources() { return this.research.getSources(); }
  @Get("locations") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  locations(@Query("q") query: string) { return this.research.searchVerifiedLocations(query); }
  @Get("jpl-observation") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  jplObservation(@Req() req: { panditUser: { id: string } }, @Query() query: Record<string,string>) {
    return this.research.fetchJplObservation(query);
  }
  @Get("comparisons") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  list(@Req() req: { panditUser: { id: string } }, @Query("limit") limit?: string) {
    return this.research.list(req.panditUser.id, Number(limit ?? 50));
  }
  @Post("compare") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  compare(@Req() req: { panditUser: { id: string } }, @Body() body: Parameters<EphemerisResearchService["compare"]>[1]) {
    return this.research.compare(req.panditUser.id, body);
  }
}

@Controller("admin/research/ephemeris")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class AdminEphemerisResearchController {
  constructor(private readonly research: EphemerisResearchService) {}
  @Get("sources") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  sources() { return this.research.getSources(); }
  @Get("comparisons") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  list(@Query("limit") limit?: string) { return this.research.list(undefined, Number(limit ?? 50)); }
}

@Controller("super-admin/research/ephemeris")
@UseGuards(SuperAdminAuthGuard, SuperAdminGuard, AdminPermissionGuard)
export class SuperAdminEphemerisResearchController {
  constructor(private readonly research: EphemerisResearchService) {}
  @Get("sources") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  sources() { return this.research.getSources(); }
  @Get("locations") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  locations(@Query("q") query: string) { return this.research.searchVerifiedLocations(query); }
  @Get("jpl-observation") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  jplObservation(@Req() req: { adminUser: { id: string } }, @Query() query: Record<string,string>) {
    return this.research.fetchJplObservation(query);
  }
  @Get("comparisons") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  list(@Query("limit") limit?: string) { return this.research.list(undefined, Number(limit ?? 50)); }
  @Post("compare") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  compare(@Req() req: { adminUser: { id: string } }, @Body() body: Parameters<EphemerisResearchService["compare"]>[1]) {
    return this.research.compare(req.adminUser.id, body);
  }
}
