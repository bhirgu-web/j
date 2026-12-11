import { Controller,Param,Post,Req,UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { OneHundredMsProviderService } from "./100ms-provider.service";

@Controller("customer/consultations/bookings")
@UseGuards(CustomerAuthGuard)
export class CustomerConsultationMediaController {
  constructor(private readonly media:OneHundredMsProviderService){}
  @Post(":bookingId/join-token")
  join(@Req() req:{customerUser:{id:string}},@Param("bookingId") bookingId:string){
    return this.media.issueJoinToken({kind:"customer",userId:req.customerUser.id},bookingId);
  }
}

@Controller("pandit/consultations/bookings")
@UseGuards(PanditAuthGuard)
export class PanditConsultationMediaController {
  constructor(private readonly media:OneHundredMsProviderService){}
  @Post(":bookingId/join-token")
  join(@Req() req:{panditUser:{id:string}},@Param("bookingId") bookingId:string){
    return this.media.issueJoinToken({kind:"pandit",userId:req.panditUser.id},bookingId);
  }
}
