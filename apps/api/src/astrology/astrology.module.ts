import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { BirthLocationController } from "./birth-location.controller";
import { CustomerKundliController } from "./customer-kundli.controller";
import { LocalPanchangController } from "./local-panchang.controller";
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
import { KnowledgeAuditService } from "./knowledge-audit.service";
import { KnowledgeAuthorizationGuard } from "./knowledge-authorization.guard";
import { CustomerConsentService } from "./customer-consent.service";
import { CustomerConsentController } from "./customer-consent.controller";
import { PractitionerAssignmentController } from "./practitioner-assignment.controller";
import { PractitionerAssignedCustomersController } from "./practitioner-assigned-customers.controller";

@Module({
  imports: [AuthModule],
  controllers: [
    BirthLocationController,
    CustomerKundliController,
    LocalPanchangController,
    CustomerConsentController,
    PractitionerAssignmentController,
    PractitionerAssignedCustomersController,
    BirthLocationAdminController,
    PanditEphemerisResearchController,
    JyotishiEphemerisResearchController,
    AdminEphemerisResearchController,
    SuperAdminEphemerisResearchController,
  ],
  providers: [BirthLocationService, BirthKundliService, BirthLocationAdminService, EphemerisResearchService, KnowledgeAuditService, KnowledgeAuthorizationGuard, CustomerConsentService, AdminPermissionGuard],
  exports: [BirthLocationService, BirthKundliService, EphemerisResearchService, KnowledgeAuditService, KnowledgeAuthorizationGuard, CustomerConsentService],
})
export class AstrologyModule {}
