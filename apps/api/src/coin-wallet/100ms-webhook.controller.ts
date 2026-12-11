import { BadRequestException, Controller, Headers, Post, Req } from "@nestjs/common";
import { OneHundredMsWebhookService } from "./100ms-webhook.service";

@Controller("webhooks/100ms")
export class OneHundredMsWebhookController {
  constructor(private readonly webhook: OneHundredMsWebhookService) {}

  @Post()
  receive(
    @Req() request: { rawBody?: Buffer },
    @Headers("x-kpfj-webhook-secret") secretHeader: string,
  ) {
    if (!Buffer.isBuffer(request.rawBody)) {
      throw new BadRequestException("Raw webhook body is unavailable.");
    }
    return this.webhook.receive({ rawBody: request.rawBody, secretHeader: secretHeader ?? "" });
  }
}
