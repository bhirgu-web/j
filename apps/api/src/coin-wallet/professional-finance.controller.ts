import { Body, Controller, Get, Param, Post, Query, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { ProfessionalFinanceReadService } from "./professional-finance-read.service";
import { ProfessionalSettlementService } from "./professional-settlement.service";

@Controller("admin/professional-finance")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class AdminProfessionalFinanceController {
  constructor(
    private readonly finance: ProfessionalFinanceReadService,
    private readonly settlements: ProfessionalSettlementService,
  ) {}

  @Get("earnings")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  listEarnings(@Req() req: { adminUser: { id: string } }, @Query("providerType") providerType?: string, @Query("status") status?: string) {
    return this.finance.listEarnings(req.adminUser.id, providerType, status);
  }

  @Get("earnings/:id")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  getEarning(@Req() req: { adminUser: { id: string } }, @Param("id") id: string) {
    return this.finance.getEarning(req.adminUser.id, id);
  }

  @Get("settlements")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  listSettlements(@Req() req: { adminUser: { id: string } }, @Query("providerType") providerType?: string, @Query("status") status?: string) {
    return this.finance.listSettlements(req.adminUser.id, providerType, status);
  }

  @Post("settlements")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:prepare")
  createDraft(@Req() req: { adminUser: { id: string } }, @Body() body: { providerType?: unknown; professionalProfileId?: unknown; earningEntryIds?: unknown }) {
    return this.settlements.createDraft(req.adminUser, body);
  }

  @Post("settlements/:id/submit")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:prepare")
  submitDraft(@Req() req: { adminUser: { id: string } }, @Param("id") id: string) {
    return this.settlements.submitDraft(req.adminUser, id);
  }

  @Post("settlements/:id/review")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:approve")
  review(@Req() req: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: { decision?: unknown; reason?: unknown }) {
    return this.settlements.review(req.adminUser, id, body.decision, body.reason);
  }

  @Post("settlements/:id/record-payment")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:record_payment")
  recordPayment(@Req() req: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: { paymentReference?: unknown; paidAt?: unknown }) {
    return this.settlements.recordPayment(req.adminUser, id, body);
  }
}
