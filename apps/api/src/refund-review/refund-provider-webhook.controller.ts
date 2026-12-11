import { BadRequestException, Controller, Headers, Post, Req } from "@nestjs/common";
import { ExceptionalRefundExecutionService } from "./exceptional-refund-execution.service";

@Controller("webhooks")
export class RefundProviderWebhookController {
  constructor(private readonly execution:ExceptionalRefundExecutionService) {}

  @Post("cashfree-refunds")
  cashfreeRefunds(
    @Req() request:{rawBody?:Buffer},
    @Headers("x-webhook-signature") signature:string,
    @Headers("x-webhook-timestamp") timestamp:string,
  ) {
    if(!Buffer.isBuffer(request.rawBody))
      throw new BadRequestException("Raw webhook body is unavailable; signature cannot be verified.");
    // Cashfree documents signature and timestamp headers, not a webhook event ID.
    // The service therefore deduplicates deliveries by the verified raw payload hash.
    return this.execution.handleCashfreeRefundWebhook({
      rawBody:request.rawBody,signature:signature??"",timestamp:timestamp??"",eventId:""
    });
  }

  @Post("razorpay-refunds")
  razorpayRefunds(
    @Req() request:{rawBody?:Buffer},
    @Headers("x-razorpay-signature") signature:string,
    @Headers("x-razorpay-event-id") eventId:string,
  ) {
    if(!Buffer.isBuffer(request.rawBody))
      throw new BadRequestException("Raw webhook body is unavailable; signature cannot be verified.");
    return this.execution.handleRazorpayRefundWebhook({
      rawBody:request.rawBody,signature:signature??"",eventId:eventId??""
    });
  }
}
