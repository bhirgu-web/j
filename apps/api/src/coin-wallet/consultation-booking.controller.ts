import { Body, Controller, Get, Param, Post, Req, UseGuards } from "@nestjs/common";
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
  @Post(":bookingId/reschedule")
  requestReschedule(@Req() req:{customerUser:{id:string}},@Param("bookingId") bookingId:string,@Body() body:{scheduledAt?:unknown}) { return this.bookings.requestReschedule(req.customerUser.id,bookingId,body); }
  @Post(":bookingId/cancel")
  cancel(@Req() req:{customerUser:{id:string}},@Param("bookingId") bookingId:string) {
    return this.bookings.cancelRequested(req.customerUser.id,bookingId);
  }
  @Get()
  list(@Req() req:{customerUser:{id:string}}) {
    return this.bookings.list(req.customerUser.id);
  }
}
