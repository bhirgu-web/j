import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { BirthLocationController } from "./birth-location.controller";
import { BirthLocationService } from "./birth-location.service";
import { BirthLocationAdminController } from "./birth-location-admin.controller";
import { BirthLocationAdminService } from "./birth-location-admin.service";

@Module({
  imports: [AuthModule],
  controllers: [BirthLocationController, BirthLocationAdminController],
  providers: [BirthLocationService, BirthLocationAdminService, AdminPermissionGuard],
  exports: [BirthLocationService],
})
export class AstrologyModule {}
