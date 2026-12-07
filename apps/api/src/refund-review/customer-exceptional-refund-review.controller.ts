import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { ExceptionalRefundReviewService } from "./exceptional-refund-review.service";

@Controller("customer/refund-review-cases")
@UseGuards(CustomerAuthGuard)
export class CustomerExceptionalRefundReviewController {
  constructor(private readonly reviews: ExceptionalRefundReviewService) {}

  @Get()
  list(@Req() req: { customerUser: { id: string } }) {
    return this.reviews.listCustomerCases(req.customerUser.id);
  }

  @Get("sources")
  sources(@Req() req: { customerUser: { id: string } }) {
    return this.reviews.listCustomerSources(req.customerUser.id);
  }

  @Post()
  submit(
    @Req() req: { customerUser: { id: string } },
    @Body() body: Record<string, unknown>,
  ) {
    return this.reviews.submit(req.customerUser.id, body, req.customerUser.id);
  }
}
