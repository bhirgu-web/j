import { Body, Controller, Get, Param, Post, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { BirthLocationAdminService } from "./birth-location-admin.service";
import { ResolvedBirthLocationInput } from "./location";

@Controller("admin/locations/birth")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class BirthLocationAdminController {
  constructor(private readonly locations: BirthLocationAdminService) {}

  @Get("stats")
  @SetMetadata(ADMIN_PERMISSION_KEY, "locations:verify")
  getCatalogueStats() {
    return this.locations.getCatalogueStats();
  }

  @Get("pending")
  @SetMetadata(ADMIN_PERMISSION_KEY, "locations:verify")
  listPending() {
    return this.locations.listPending();
  }

  @Post("references")
  @SetMetadata(ADMIN_PERMISSION_KEY, "locations:submit")
  submit(@Req() request: { adminUser: { id: string } }, @Body() body: ResolvedBirthLocationInput & { sourceEvidenceUrl?: unknown; importReviewReference?: unknown; crosswalkReviewerId?: unknown; crosswalkReviewedAt?: unknown }) {
    return this.locations.submit(request.adminUser.id, body);
  }

  @Post("references/batch")
  @SetMetadata(ADMIN_PERMISSION_KEY, "locations:submit")
  submitBatch(@Req() request: { adminUser: { id: string } }, @Body() body: { candidates?: unknown }) {
    return this.locations.submitBatch(request.adminUser.id, body?.candidates);
  }

  @Post("references/:id/verify")
  @SetMetadata(ADMIN_PERMISSION_KEY, "locations:verify")
  verify(@Req() request: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: { verificationNotes?: unknown; verificationChecks?: unknown }) {
    return this.locations.verify(request.adminUser.id, id, body);
  }
}
