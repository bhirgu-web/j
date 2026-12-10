import { Controller,Get,Param,Post,Req,UseGuards } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";

import { JyotishiAuthGuard } from "../auth/jyotishi-auth.guard";
import { ConsultationNotificationService } from "./consultation-notification.service";

@Controller("customer/consultations/notifications")
@UseGuards(CustomerAuthGuard)
export class CustomerConsultationNotificationController {
  constructor(private readonly notifications:ConsultationNotificationService){}
  @Get()
  list(@Req() req:{customerUser:{id:string}}){return this.notifications.listForUser(req.customerUser.id);}
  @Post(":notificationId/read")
  markRead(@Req() req:{customerUser:{id:string}},@Param("notificationId") id:string){return this.notifications.markRead(req.customerUser.id,id);}
}

@Controller("pandit/consultations/notifications")
@UseGuards(PanditAuthGuard)
export class PanditConsultationNotificationController {
  constructor(private readonly notifications:ConsultationNotificationService){}
  @Get()
  list(@Req() req:{panditUser:{id:string}}){return this.notifications.listForUser(req.panditUser.id);}
  @Post(":notificationId/read")
  markRead(@Req() req:{panditUser:{id:string}},@Param("notificationId") id:string){return this.notifications.markRead(req.panditUser.id,id);}
}


@Controller("jyotishi/consultations/notifications")
@UseGuards(JyotishiAuthGuard)
export class JyotishiConsultationNotificationController {
  constructor(private readonly notifications:ConsultationNotificationService){}
  @Get()
  list(@Req() req:{jyotishiUser:{id:string}}){return this.notifications.listForUser(req.jyotishiUser.id);}
  @Post(":notificationId/read")
  markRead(@Req() req:{jyotishiUser:{id:string}},@Param("notificationId") id:string){return this.notifications.markRead(req.jyotishiUser.id,id);}
}
