import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminPermissionGuard } from "../auth/admin-permission.guard";
import { WebsiteAdminController } from "./website-admin.controller";
import { WebsiteAdminService } from "./website-admin.service";
import { WebsitePublicController } from "./website-public.controller";
import { CmsPublicController } from "./cms-public.controller";
import { CmsPublicService } from "./cms-public.service";
import { CmsAdminController } from "./cms-admin.controller";
import { CmsAdminService } from "./cms-admin.service";

@Module({
  imports:[AuthModule],
  controllers:[WebsiteAdminController,WebsitePublicController,CmsPublicController,CmsAdminController],
  providers:[WebsiteAdminService,CmsPublicService,CmsAdminService,AdminPermissionGuard],
})
export class WebsiteAdminModule {}
