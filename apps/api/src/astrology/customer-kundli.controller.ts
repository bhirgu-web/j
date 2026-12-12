import { Body, Controller, ForbiddenException, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { BirthKundliService } from "./birth-kundli.service";
import { CustomerKundliPreviewDto, CustomerKundliPreviewValidationPipe } from "./customer-kundli-preview.dto";

@Controller("kundli")
@UseGuards(CustomerAuthGuard)
export class CustomerKundliController {
  constructor(@Inject(BirthKundliService) private readonly kundli: BirthKundliService) {}

  @Post("preview")
  preview(
    @Req() request: { customerUser: { id: string } },
    @Body(new CustomerKundliPreviewValidationPipe()) body: CustomerKundliPreviewDto,
  ) {
    // Fail closed: a research label is not an access-control mechanism.
    // Enable only in a deliberately configured, isolated research environment.
    if (process.env.KUNDLI_RESEARCH_PREVIEW_ENABLED !== "true") {
      throw new ForbiddenException("Kundli research preview is disabled.");
    }
    // The authenticated customer identity comes only from CustomerAuthGuard.
    // This research preview is deliberately not persisted as a customer record.
    return this.kundli.calculate(request.customerUser.id, {
      birthPlaceId: body.birthPlaceId,
      localDate: body.localDate,
      localTime: body.localTime,
      ...(body.jatakName ? { jatakName: body.jatakName } : {}),
    });
  }
}
