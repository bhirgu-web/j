import { Controller,Param,Post,Req,UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { ConsultationSessionService } from "./consultation-session.service";

@Controller("customer/consultations/bookings")
@UseGuards(CustomerAuthGuard)
export class CustomerConsultationSessionController {
  constructor(private readonly sessions:ConsultationSessionService){}
  @Post(":bookingId/start")
  start(@Req() req:{customerUser:{id:string}},@Param("bookingId") bookingId:string){
    return this.sessions.start({kind:"customer",userId:req.customerUser.id},bookingId);
  }
  @Post(":bookingId/end")
  end(@Req() req:{customerUser:{id:string}},@Param("bookingId") bookingId:string){
    return this.sessions.interrupt({kind:"customer",userId:req.customerUser.id},bookingId);
  }
}

@Controller("pandit/consultations/bookings")
@UseGuards(PanditAuthGuard)
export class PanditConsultationSessionController {
  constructor(private readonly sessions:ConsultationSessionService){}
  @Post(":bookingId/start")
  start(@Req() req:{panditUser:{id:string}},@Param("bookingId") bookingId:string){
    return this.sessions.start({kind:"pandit",userId:req.panditUser.id},bookingId);
  }
  @Post(":bookingId/end")
  end(@Req() req:{panditUser:{id:string}},@Param("bookingId") bookingId:string){
    return this.sessions.interrupt({kind:"pandit",userId:req.panditUser.id},bookingId);
  }
}
