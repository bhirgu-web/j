import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { WebsiteAdminController } from "./website-admin.controller";
import { WebsiteAdminService } from "./website-admin.service";
import { WebsitePublicController } from "./website-public.controller";

@Module({
  imports:[AuthModule],
  controllers:[WebsiteAdminController,WebsitePublicController],
  providers:[WebsiteAdminService,AdminPermissionGuard],
})
export class WebsiteAdminModule {}
