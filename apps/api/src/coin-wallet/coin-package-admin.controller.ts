import { Body, Controller, Get, Param, Patch, Post, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { CoinPackageAdminService } from "./coin-package-admin.service";

@Controller("admin/coin-packages")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class CoinPackageAdminController {
  constructor(private readonly packages: CoinPackageAdminService) {}

  @Get()
  @SetMetadata(ADMIN_PERMISSION_KEY, "coins:manage")
  list() { return this.packages.listPackages(); }

  @Post()
  @SetMetadata(ADMIN_PERMISSION_KEY, "coins:manage")
  create(@Req() request: { adminUser: { id: string } }, @Body() body: Record<string, unknown>) {
    return this.packages.createPackage(request.adminUser.id, body);
  }

  @Patch(":id")
  @SetMetadata(ADMIN_PERMISSION_KEY, "coins:manage")
  update(@Req() request: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: Record<string, unknown>) {
    return this.packages.updatePackage(request.adminUser.id, id, body);
  }
}
