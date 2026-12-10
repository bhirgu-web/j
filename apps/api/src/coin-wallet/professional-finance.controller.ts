import { Controller, Get, Param, Query, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { ProfessionalFinanceReadService } from "./professional-finance-read.service";

@Controller("admin/professional-finance")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class AdminProfessionalFinanceController {
  constructor(private readonly finance: ProfessionalFinanceReadService) {}

  @Get("earnings")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  listEarnings(
    @Req() req: { adminUser: { id: string } },
    @Query("providerType") providerType?: string,
    @Query("status") status?: string,
  ) {
    return this.finance.listEarnings(req.adminUser.id, providerType, status);
  }

  @Get("earnings/:id")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  getEarning(@Req() req: { adminUser: { id: string } }, @Param("id") id: string) {
    return this.finance.getEarning(req.adminUser.id, id);
  }

  @Get("settlements")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  listSettlements(
    @Req() req: { adminUser: { id: string } },
    @Query("providerType") providerType?: string,
    @Query("status") status?: string,
  ) {
    return this.finance.listSettlements(req.adminUser.id, providerType, status);
  }
}
