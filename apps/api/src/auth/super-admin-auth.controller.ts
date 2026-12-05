import { Body,Controller,Get,Post,Req } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { SuperAdminAuthGuard } from "./super-admin-auth.guard";
import { SuperAdminGuard } from "./super-admin.guard";
import { UseGuards } from "@nestjs/common";
@Controller("super-admin/auth")
export class SuperAdminAuthController {
  constructor(private readonly auth:AuthService) {}
  @Post("login") login(@Body() body:{username?:unknown;password?:unknown}) { return this.auth.login(body.username,body.password,"super_admin"); }
  @UseGuards(SuperAdminAuthGuard,SuperAdminGuard) @Get("me") me(@Req() request:{adminUser:unknown}) { return request.adminUser; }
  @UseGuards(SuperAdminAuthGuard,SuperAdminGuard) @Post("logout") logout(@Req() request:{headers:{authorization:string}}) { return this.auth.logout(request.headers.authorization.slice(7)); }
  @UseGuards(SuperAdminAuthGuard,SuperAdminGuard) @Post("change-password")
  changePassword(@Req() request:{adminUser:{id:string}},@Body() body:{currentPassword?:unknown;newPassword?:unknown}) { return this.auth.changePassword(request.adminUser.id,body.currentPassword,body.newPassword); }
}
