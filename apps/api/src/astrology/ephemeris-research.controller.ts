import { Body, Controller, Get, Param, Post, Query, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { ProfessionalPortalAuthGuard } from "../auth/professional-portal-auth.guard";
import { ProfessionalPermissionGuard } from "../auth/professional-permission.guard";
import { SuperAdminAuthGuard } from "../auth/super-admin-auth.guard";
import { SuperAdminGuard } from "../auth/super-admin.guard";
import { EphemerisResearchService } from "./ephemeris-research.service";

type ProfessionalResearchRequest = { adminUser?: { id: string }; panditUser?: { id: string }; jyotishiUser?: { id: string } };
function researchActorId(request: ProfessionalResearchRequest): string {
  const actorId = request.adminUser?.id ?? request.panditUser?.id ?? request.jyotishiUser?.id;
  if (!actorId) throw new Error("Authenticated research actor is missing.");
  return actorId;
}

@Controller("pandit/research/ephemeris")
@UseGuards(ProfessionalPortalAuthGuard, ProfessionalPermissionGuard)
export class PanditEphemerisResearchController {
  constructor(private readonly research: EphemerisResearchService) {}
  @Get("sources") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  sources() { return this.research.getSources(); }
  @Get("locations") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  locations(@Query("q") query: string) { return this.research.searchVerifiedLocations(query); }
  @Get("jpl-observation") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  jplObservation(@Query() query: Record<string,string>) {
    return this.research.fetchJplObservation(query);
  }
  @Get("indian-imports") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  indianImports() { return this.research.listIndianSourceImports(true); }
  @Get("comparisons") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  list(@Req() req: ProfessionalResearchRequest, @Query("limit") limit?: string) {
    return this.research.list(req.adminUser ? undefined : researchActorId(req), Number(limit ?? 50));
  }
  @Post("compare") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  compare(@Req() req: ProfessionalResearchRequest, @Body() body: Parameters<EphemerisResearchService["compare"]>[1]) {
    return this.research.compare(researchActorId(req), body);
  }
}


@Controller("jyotishi/research/ephemeris")
@UseGuards(ProfessionalPortalAuthGuard, ProfessionalPermissionGuard)
export class JyotishiEphemerisResearchController {
  constructor(private readonly research: EphemerisResearchService) {}
  @Get("sources") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  sources() { return this.research.getSources(); }
  @Get("locations") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  locations(@Query("q") query: string) { return this.research.searchVerifiedLocations(query); }
  @Get("jpl-observation") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  jplObservation(@Query() query: Record<string,string>) { return this.research.fetchJplObservation(query); }
  @Get("indian-imports") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  indianImports() { return this.research.listIndianSourceImports(true); }
  @Get("comparisons") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  list(@Req() req: ProfessionalResearchRequest, @Query("limit") limit?: string) {
    return this.research.list(researchActorId(req), Number(limit ?? 50));
  }
  @Post("compare") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  compare(@Req() req: ProfessionalResearchRequest, @Body() body: Parameters<EphemerisResearchService["compare"]>[1]) {
    return this.research.compare(researchActorId(req), body);
  }
}

@Controller("admin/research/ephemeris")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class AdminEphemerisResearchController {
  constructor(private readonly research: EphemerisResearchService) {}
  @Get("sources") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  sources() { return this.research.getSources(); }
  @Get("indian-imports") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  indianImports() { return this.research.listIndianSourceImports(false); }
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
  jplObservation(@Query() query: Record<string,string>) {
    return this.research.fetchJplObservation(query);
  }
  @Get("indian-imports") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  indianImports() { return this.research.listIndianSourceImports(false); }
  @Post("indian-imports") @SetMetadata(ADMIN_PERMISSION_KEY,"research:configure")
  createIndianImport(@Req() req: { adminUser: { id: string } }, @Body() body: Parameters<EphemerisResearchService["createIndianSourceImport"]>[1]) {
    return this.research.createIndianSourceImport(req.adminUser.id,body);
  }
  @Post("indian-imports/:id/verify") @SetMetadata(ADMIN_PERMISSION_KEY,"research:configure")
  verifyIndianImport(@Req() req: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: { reviewNotes?: unknown }) {
    return this.research.verifyIndianSourceImport(req.adminUser.id,id,body.reviewNotes);
  }
  @Get("comparisons") @SetMetadata(ADMIN_PERMISSION_KEY,"research:read")
  list(@Query("limit") limit?: string) { return this.research.list(undefined, Number(limit ?? 50)); }
  @Post("compare") @SetMetadata(ADMIN_PERMISSION_KEY,"research:compare")
  compare(@Req() req: { adminUser: { id: string } }, @Body() body: Parameters<EphemerisResearchService["compare"]>[1]) {
    return this.research.compare(req.adminUser.id, body);
  }
}
