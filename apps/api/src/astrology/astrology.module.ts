import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { BirthLocationController } from "./birth-location.controller";
import { CustomerKundliController } from "./customer-kundli.controller";
import { CustomerPanchangController } from "./customer-panchang.controller";
import { BirthLocationService } from "./birth-location.service";
import { BirthKundliService } from "./birth-kundli.service";
import { BirthLocationAdminController } from "./birth-location-admin.controller";
import { BirthLocationAdminService } from "./birth-location-admin.service";
import {
  AdminEphemerisResearchController,
  PanditEphemerisResearchController,
  JyotishiEphemerisResearchController,
  SuperAdminEphemerisResearchController,
} from "./ephemeris-research.controller";
import { EphemerisResearchService } from "./ephemeris-research.service";

@Module({
  imports: [AuthModule],
  controllers: [
    BirthLocationController,
    CustomerKundliController,
    CustomerPanchangController,
    BirthLocationAdminController,
    PanditEphemerisResearchController,
    JyotishiEphemerisResearchController,
    AdminEphemerisResearchController,
    SuperAdminEphemerisResearchController,
  ],
  providers: [BirthLocationService, BirthKundliService, BirthLocationAdminService, EphemerisResearchService, AdminPermissionGuard],
  exports: [BirthLocationService, BirthKundliService, EphemerisResearchService],
})
export class AstrologyModule {}
