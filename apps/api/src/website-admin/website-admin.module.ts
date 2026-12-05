import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { WebsiteAdminController } from "./website-admin.controller";
import { WebsiteAdminService } from "./website-admin.service";

@Module({
  imports:[AuthModule],
  controllers:[WebsiteAdminController],
  providers:[WebsiteAdminService,AdminPermissionGuard],
})
export class WebsiteAdminModule {}
