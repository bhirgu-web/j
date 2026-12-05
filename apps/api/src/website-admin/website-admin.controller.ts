import { Body, Controller, Get, Param, Patch, Req, UseGuards, SetMetadata } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { WebsiteAdminService } from "./website-admin.service";

@Controller("admin/website")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class WebsiteAdminController {
  constructor(private readonly website: WebsiteAdminService) {}

  @Get("themes")
  @SetMetadata(ADMIN_PERMISSION_KEY, "themes:manage")
  getThemes() { return this.website.getThemes(); }

  @Patch("themes/active")
  @SetMetadata(ADMIN_PERMISSION_KEY, "themes:manage")
  activateTheme(@Req() request: { adminUser: { id:string } }, @Body() body: { themeCode?: unknown }) {
    return this.website.activateTheme(request.adminUser.id, body.themeCode);
  }

  @Get("features")
  @SetMetadata(ADMIN_PERMISSION_KEY, "features:manage")
  getFeatures() { return this.website.getFeatures(); }

  @Patch("features/:key")
  @SetMetadata(ADMIN_PERMISSION_KEY, "features:manage")
  updateFeature(@Req() request: { adminUser: { id:string } }, @Param("key") key:string, @Body() body: { isEnabled?: unknown; isVisible?: unknown }) {
    return this.website.updateFeature(request.adminUser.id,key,body);
  }
}
