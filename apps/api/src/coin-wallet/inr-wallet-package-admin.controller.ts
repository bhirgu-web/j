import { Body, Controller, Get, Param, Patch, Post, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { InrWalletPackageAdminService } from "./inr-wallet-package-admin.service";

@Controller("admin/inr-wallet/packages")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
@SetMetadata(ADMIN_PERMISSION_KEY, "wallet:manage")
export class InrWalletPackageAdminController {
  constructor(private readonly packages: InrWalletPackageAdminService) {}

  @Get()
  list() {
    return this.packages.listPackages();
  }

  @Post()
  create(@Req() request: { adminUser: { id: string } }, @Body() body: Record<string, unknown>) {
    return this.packages.createPackage(request.adminUser.id, body);
  }

  @Patch(":id")
  update(@Req() request: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: Record<string, unknown>) {
    return this.packages.updatePackage(request.adminUser.id, id, body);
  }
}
