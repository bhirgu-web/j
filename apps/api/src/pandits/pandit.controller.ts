import { BadRequestException,Body,Controller,Get,Headers,Param,Patch,Post,Put,Query,Req,UseGuards,SetMetadata,StreamableFile } from "@nestjs/common";
import { PanditAuthGuard } from "../auth/pandit-auth.guard";
import { AdminAuthGuard } from "../auth/admin-auth.guard";
import { AdminPermissionGuard,ADMIN_PERMISSION_KEY } from "../auth/admin-permission.guard";
import { PanditService } from "./pandit.service";
import { PanditDocumentService } from "./pandit-document.service";

@Controller("pandit")
@UseGuards(PanditAuthGuard)
export class PanditController {
 constructor(private readonly pandits:PanditService,private readonly documents:PanditDocumentService){}
 @Get("application") getMine(@Req() req:{panditUser:{id:string}}){return this.pandits.getMyApplication(req.panditUser.id);}
 @Post("application") submit(@Req() req:{panditUser:{id:string}},@Body() body:Record<string,unknown>){return this.pandits.submitApplication(req.panditUser.id,body);}
 @Post("documents/upload-intents") createDocumentUploadIntent(@Req() req:{panditUser:{id:string}},@Body() body:Record<string,unknown>){return this.documents.createUploadIntent(req.panditUser.id,body);}
 @Put("documents/:documentId/content") uploadDocument(@Req() req:AsyncIterable<Uint8Array> & {panditUser:{id:string}},@Param("documentId") documentId:string,@Headers("content-type") contentType?:string){
  if(contentType!=="application/octet-stream")throw new BadRequestException("Upload content must use application/octet-stream.");
  return this.documents.uploadDocument(req.panditUser.id,documentId,req);
 }
 @Get("bookings") getBookings(@Req() req:{panditUser:{id:string}}){return this.pandits.listMyConsultationBookings(req.panditUser.id);}
 @Post("bookings/:bookingId/respond") respondToBooking(@Req() req:{panditUser:{id:string}},@Param("bookingId") bookingId:string,@Body() body:{decision?:unknown;reason?:unknown}){return this.pandits.respondToConsultationBooking(req.panditUser.id,bookingId,body);}
 @Post("bookings/reschedule-requests/:requestId/respond") respondToReschedule(@Req() req:{panditUser:{id:string}},@Param("requestId") requestId:string,@Body() body:{decision?:unknown;reason?:unknown}){return this.pandits.respondToRescheduleRequest(req.panditUser.id,requestId,body);}
 @Post("bookings/:bookingId/cancel") cancelBooking(@Req() req:{panditUser:{id:string}},@Param("bookingId") bookingId:string,@Body() body:{reason?:unknown}){return this.pandits.cancelAcceptedConsultationBooking(req.panditUser.id,bookingId,body);}
 @Get("availability") getAvailability(@Req() req:{panditUser:{id:string}}){return this.pandits.getMyAvailability(req.panditUser.id);}
 @Put("availability") saveAvailability(@Req() req:{panditUser:{id:string}},@Body() body:{items?:unknown;timezone?:unknown}){return this.pandits.replaceMyAvailability(req.panditUser.id,body.items,body.timezone);}
}

@Controller("admin/pandits")
@UseGuards(AdminAuthGuard,AdminPermissionGuard)
export class AdminPanditsController {
 constructor(private readonly pandits:PanditService,private readonly documents:PanditDocumentService){}
 @Get()
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 list(@Query("status") status?:string){return this.pandits.listApplications(status);}
 @Get(":id")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 get(@Param("id") id:string){return this.pandits.getApplication(id);}
 @Get(":id/consultation-bookings")
 @SetMetadata(ADMIN_PERMISSION_KEY,"bookings:manage")
 listConsultationBookings(@Req() req:{adminUser:{id:string}},@Param("id") id:string){return this.pandits.listAdminConsultationBookings(req.adminUser.id,id);}
 @Get(":id/availability")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 getAvailability(@Req() req:{adminUser:{id:string}},@Param("id") id:string){return this.pandits.getAdminAvailability(req.adminUser.id,id);}
 @Get(":id/external-document-requests")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 listExternalDocumentRequests(@Param("id") id:string){return this.pandits.listExternalDocumentRequests(id);}
 @Post(":id/external-document-requests")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 createExternalDocumentRequest(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Body() body:{documentLabel?:unknown;requestNote?:unknown}){return this.pandits.createExternalDocumentRequest(req.adminUser.id,id,body);}
 @Patch(":id/external-document-requests/:requestId")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 updateExternalDocumentRequest(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Param("requestId") requestId:string,@Body() body:{status?:unknown;reviewNote?:unknown}){return this.pandits.updateExternalDocumentRequest(req.adminUser.id,id,requestId,body);}
 @Get(":id/documents/:documentId/download")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandit_documents:read")
 async downloadDocument(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Param("documentId") documentId:string){
  const file=await this.documents.getAdminDocumentDownload(req.adminUser.id,id,documentId);
  const fallback=file.filename.replace(/[^\x20-\x7e]/g,"_").replace(/["\\]/g,"_");
  const disposition="attachment; filename=\""+fallback+"\"; filename*=UTF-8''"+encodeURIComponent(file.filename);
  return new StreamableFile(file.bytes,{type:file.mimeType,disposition,length:file.bytes.byteLength});
 }
 @Patch(":id/verification")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 transition(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Body() body:{status?:unknown;reason?:unknown}){return this.pandits.transition(req.adminUser.id,id,body);}
 @Patch(":id/documents/:documentId/review")
 @SetMetadata(ADMIN_PERMISSION_KEY,"pandits:manage")
 reviewDocument(@Req() req:{adminUser:{id:string}},@Param("id") id:string,@Param("documentId") documentId:string,@Body() body:{status?:unknown;reason?:unknown}){return this.pandits.reviewDocument(req.adminUser.id,id,documentId,body);}
}
