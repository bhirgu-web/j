import { Body, Controller, Get, Param, Put, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { CmsAdminService } from "./cms-admin.service";

@Controller("admin/website")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class CmsAdminController {
  constructor(private readonly cms: CmsAdminService) {}

  @Get("menus")
  @SetMetadata(ADMIN_PERMISSION_KEY, "content:manage")
  listMenus() { return this.cms.listMenus(); }

  @Put("menus/:key")
  @SetMetadata(ADMIN_PERMISSION_KEY, "content:manage")
  saveMenu(@Req() request: { adminUser:{id:string} }, @Param("key") key:string, @Body() body: unknown) {
    return this.cms.saveMenu(request.adminUser.id,key,body);
  }
}
