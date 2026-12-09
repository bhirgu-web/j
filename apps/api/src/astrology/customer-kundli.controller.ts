import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { BirthKundliService } from "./birth-kundli.service";

@Controller("kundli")
@UseGuards(CustomerAuthGuard)
export class CustomerKundliController {
  constructor(private readonly kundli: BirthKundliService) {}

  @Post("preview")
  preview(
    @Req() request: { customerUser: { id: string } },
    @Body() body: { birthPlaceId?: unknown; localDate?: unknown; localTime?: unknown },
  ) {
    // The authenticated customer identity comes only from CustomerAuthGuard.
    // This research preview is deliberately not persisted as a customer record.
    void request.customerUser.id;
    return this.kundli.calculate({
      birthPlaceId: body.birthPlaceId,
      localDate: body.localDate,
      localTime: body.localTime,
    });
  }
}
