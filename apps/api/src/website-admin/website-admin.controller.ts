import { Body, Controller, Get, Param, Patch, Post, Put, Req, UseGuards, SetMetadata } from "@nestjs/common";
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

  @Get("pages")
  @SetMetadata(ADMIN_PERMISSION_KEY, "content:manage")
  listPages() { return this.website.listPages(); }

  @Post("pages")
  @SetMetadata(ADMIN_PERMISSION_KEY, "content:manage")
  createPage(@Req() request: { adminUser:{id:string} }, @Body() body: { slug?:unknown; status?:unknown; titleHi?:unknown; descriptionHi?:unknown; titleEn?:unknown; descriptionEn?:unknown; seoTitleHi?:unknown; seoDescriptionHi?:unknown; seoTitleEn?:unknown; seoDescriptionEn?:unknown }) {
    return this.website.createPage(request.adminUser.id,body);
  }

  @Get("pages/:id")
  @SetMetadata(ADMIN_PERMISSION_KEY, "content:manage")
  getPage(@Param("id") id:string) { return this.website.getPage(id); }

  @Patch("pages/:id")
  @SetMetadata(ADMIN_PERMISSION_KEY, "content:manage")
  updatePage(@Req() request: { adminUser:{id:string} }, @Param("id") id:string, @Body() body: { status?:unknown; titleHi?:unknown; descriptionHi?:unknown; titleEn?:unknown; descriptionEn?:unknown; seoTitleHi?:unknown; seoDescriptionHi?:unknown; seoTitleEn?:unknown; seoDescriptionEn?:unknown }) {
    return this.website.updatePage(request.adminUser.id,id,body);
  }

  @Get("features")
  @SetMetadata(ADMIN_PERMISSION_KEY, "features:manage")
  getFeatures() { return this.website.getFeatures(); }

  @Patch("features/:key")
  @SetMetadata(ADMIN_PERMISSION_KEY, "features:manage")
  updateFeature(@Req() request: { adminUser: { id:string } }, @Param("key") key:string, @Body() body: { isEnabled?: unknown; isVisible?: unknown }) {
    return this.website.updateFeature(request.adminUser.id,key,body);
  }
  @Put("pages/:id/sections")
  @SetMetadata(ADMIN_PERMISSION_KEY, "content:manage")
  saveSections(@Req() request: { adminUser:{id:string} }, @Param("id") id:string, @Body() body: { sections?: unknown }) {
    return this.website.saveSections(request.adminUser.id, id, body.sections);
  }

}
