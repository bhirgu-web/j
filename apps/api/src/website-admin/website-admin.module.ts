import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { WebsiteAdminController } from "./website-admin.controller";
import { WebsiteAdminService } from "./website-admin.service";
import { WebsitePublicController } from "./website-public.controller";
import { CmsPublicController } from "./cms-public.controller";
import { CmsPublicService } from "./cms-public.service";

@Module({
  imports:[AuthModule],
  controllers:[WebsiteAdminController,WebsitePublicController,CmsPublicController],
  providers:[WebsiteAdminService,CmsPublicService,AdminPermissionGuard],
})
export class WebsiteAdminModule {}
