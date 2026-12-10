import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Req, SetMetadata, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard, ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { SuperAdminAuthGuard } from "../auth/super-admin-auth.guard";
import { SuperAdminGuard } from "../auth/super-admin.guard";
import { ExceptionalRefundReviewService } from "./exceptional-refund-review.service";
import { ExceptionalRefundExecutionService } from "./exceptional-refund-execution.service";

@Controller("admin/refund-review-cases")
export class ExceptionalRefundReviewController {
  constructor(private readonly reviews: ExceptionalRefundReviewService, private readonly execution: ExceptionalRefundExecutionService) {}

  @UseGuards(AdminAuthGuard, AdminPermissionGuard)
  @Get("admin-queue")
  @SetMetadata(ADMIN_PERMISSION_KEY, "refund_review:manage")
  adminQueue(@Req() req: { adminUser: { roles: string[] } }) {
    this.assertAdminRole(req.adminUser.roles);
    return this.reviews.listAdminQueue();
  }

  @UseGuards(AdminAuthGuard, AdminPermissionGuard)
  @Post(":id/escalate")
  @SetMetadata(ADMIN_PERMISSION_KEY, "refund_review:manage")
  escalate(@Req() req: { adminUser: { id: string; roles: string[] } }, @Param("id") id: string) {
    this.assertAdminRole(req.adminUser.roles);
    return this.reviews.escalate(req.adminUser.id, id);
  }

  @UseGuards(SuperAdminAuthGuard, SuperAdminGuard)
  @Get()
  list(@Req() req: { adminUser: { roles: string[] } }) {
    if (!req.adminUser.roles.includes("super_admin")) throw new ForbiddenException("Super Admin access required.");
    return this.reviews.list();
  }

  @UseGuards(SuperAdminAuthGuard, SuperAdminGuard)
  @Patch(":id/decision")
  decide(
    @Req() req: { adminUser: { id: string; roles: string[] } },
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
  ) {
    if (!req.adminUser.roles.includes("super_admin")) throw new ForbiddenException("Super Admin access required.");
    return this.reviews.decide(req.adminUser.id, id, body);
  }

  @UseGuards(SuperAdminAuthGuard, SuperAdminGuard)
  @Post(":id/execute")
  execute(@Req() req: { adminUser: { id: string; roles: string[] } }, @Param("id") id: string) {
    if (!req.adminUser.roles.includes("super_admin")) throw new ForbiddenException("Super Admin access required.");
    return this.execution.execute(id, req.adminUser.id);
  }

  @UseGuards(SuperAdminAuthGuard, SuperAdminGuard)
  @Post("execution/:refundId/reconcile")
  reconcile(@Req() req: { adminUser: { roles: string[] } }, @Param("refundId") refundId: string) {
    if (!req.adminUser.roles.includes("super_admin")) throw new ForbiddenException("Super Admin access required.");
    return this.execution.reconcile(refundId);
  }

  private assertAdminRole(roles: string[]) {
    if (!roles.some((role) => role === "admin" || role === "super_admin")) {
      throw new ForbiddenException("Admin access required for exceptional claim escalation.");
    }
  }
}
