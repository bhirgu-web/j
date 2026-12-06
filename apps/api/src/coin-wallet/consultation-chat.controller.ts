import { Body,Controller,Get,Param,Post,Req,UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { ConsultationChatService } from "./consultation-chat.service";

@Controller("customer/consultations/bookings")
@UseGuards(CustomerAuthGuard)
export class CustomerConsultationChatController {
  constructor(private readonly chat:ConsultationChatService){}
  @Get(":bookingId/messages")
  list(@Req() req:{customerUser:{id:string}},@Param("bookingId") id:string){return this.chat.list({kind:"customer",userId:req.customerUser.id},id);}
  @Post(":bookingId/messages")
  send(@Req() req:{customerUser:{id:string}},@Param("bookingId") id:string,@Body() body:{text?:unknown}){return this.chat.send({kind:"customer",userId:req.customerUser.id},id,body?.text);}
}

@Controller("pandit/consultations/bookings")
@UseGuards(PanditAuthGuard)
export class PanditConsultationChatController {
  constructor(private readonly chat:ConsultationChatService){}
  @Get(":bookingId/messages")
  list(@Req() req:{panditUser:{id:string}},@Param("bookingId") id:string){return this.chat.list({kind:"pandit",userId:req.panditUser.id},id);}
  @Post(":bookingId/messages")
  send(@Req() req:{panditUser:{id:string}},@Param("bookingId") id:string,@Body() body:{text?:unknown}){return this.chat.send({kind:"pandit",userId:req.panditUser.id},id,body?.text);}
}
