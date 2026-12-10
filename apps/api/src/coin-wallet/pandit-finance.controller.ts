import { Body, Controller, Get, Param, Post, Query, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { PanditFinanceService } from "./pandit-finance.service";

@Controller("admin/finance")
@UseGuards(AdminAuthGuard, AdminPermissionGuard)
export class AdminPanditFinanceController {
  constructor(private readonly finance: PanditFinanceService) {}

  @Get("earnings")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  listEarnings(@Req() req: { adminUser: { id: string } }, @Query("status") status?: string) {
    return this.finance.listAdminEarnings(req.adminUser, status);
  }

  @Get("earnings/:id")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  getEarningDetail(@Req() req: { adminUser: { id: string } }, @Param("id") id: string) {
    return this.finance.getAdminEarningDetail(req.adminUser, id);
  }

  @Get("settlements")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:read")
  listSettlements(@Req() req: { adminUser: { id: string } }, @Query("status") status?: string) {
    return this.finance.listAdminSettlements(req.adminUser, status);
  }

  @Post("settlements")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:prepare")
  createDraft(@Req() req: { adminUser: { id: string } }, @Body() body: { panditProfileId?: unknown; earningEntryIds?: unknown }) {
    return this.finance.createDraft(req.adminUser, body);
  }

  @Post("settlements/:id/submit")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:prepare")
  submit(@Req() req: { adminUser: { id: string } }, @Param("id") id: string) {
    return this.finance.submitDraft(req.adminUser, id);
  }

  @Post("settlements/:id/review")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:approve")
  review(@Req() req: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: { decision?: unknown; reason?: unknown }) {
    return this.finance.review(req.adminUser, id, body.decision, body.reason);
  }

  @Post("settlements/:id/record-payment")
  @SetMetadata(ADMIN_PERMISSION_KEY, "finance:record_payment")
  recordPayment(@Req() req: { adminUser: { id: string } }, @Param("id") id: string, @Body() body: { paymentReference?: unknown; paidAt?: unknown }) {
    return this.finance.recordPayment(req.adminUser, id, body);
  }
}

@Controller("pandit/finance")
@UseGuards(PanditAuthGuard)
export class PanditOwnFinanceController {
  constructor(private readonly finance: PanditFinanceService) {}

  @Get()
  getMine(@Req() req: { panditUser: { id: string } }) {
    return this.finance.listMyFinance(req.panditUser.id);
  }
}
