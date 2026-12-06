import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { ConsultationBookingService } from "./consultation-booking.service";

@Controller("customer/consultations/bookings")
@UseGuards(CustomerAuthGuard)
export class ConsultationBookingController {
  constructor(private readonly bookings:ConsultationBookingService) {}
  @Post()
  create(@Req() req:{customerUser:{id:string}},@Body() body:Record<string,unknown>) {
    return this.bookings.create(req.customerUser.id,body);
  }
  @Get()
  list(@Req() req:{customerUser:{id:string}}) {
    return this.bookings.list(req.customerUser.id);
  }
}
