import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { SuperAdminAuthGuard } from "../auth/super-admin-auth.guard";
import { SuperAdminGuard } from "../auth/super-admin.guard";
import { ExceptionalRefundReviewService } from "./exceptional-refund-review.service";

@Controller("admin/refund-review-cases")
export class ExceptionalRefundReviewController {
  constructor(private readonly reviews: ExceptionalRefundReviewService) {}

  // Staff may escalate a customer request; this endpoint cannot approve or execute a refund.
  @UseGuards(AdminAuthGuard)
  @Post()
  submit(@Req() req: { adminUser: { id: string } }, @Body() body: Record<string, unknown>) {
    return this.reviews.submit(req.adminUser.id, body);
  }

  @UseGuards(AdminAuthGuard)
  @Get("admin-queue")
  adminQueue() {
    return this.reviews.listAdminQueue();
  }

  @UseGuards(AdminAuthGuard)
  @Post(":id/escalate")
  escalate(@Req() req: { adminUser: { id: string } }, @Param("id") id: string) {
    return this.reviews.escalate(req.adminUser.id, id);
  }

  @UseGuards(SuperAdminAuthGuard, SuperAdminGuard)
  @Get()
  list() {
    return this.reviews.list();
  }

  @UseGuards(SuperAdminAuthGuard, SuperAdminGuard)
  @Patch(":id/decision")
  decide(
    @Req() req: { adminUser: { id: string } },
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.reviews.decide(req.adminUser.id, id, body);
  }
}
