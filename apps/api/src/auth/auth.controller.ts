import { Body, Controller, Get, Param, Post, Patch, Req, UseGuards } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { AdminAuthGuard } from "./admin-auth.guard";
import { SuperAdminGuard } from "./super-admin.guard";
import { SuperAdminAuthGuard } from "./super-admin-auth.guard";
@Controller("admin/auth")
export class AuthController {
  constructor(private readonly auth:AuthService) {}
  @Post("login") login(@Body() body:{username?:unknown;password?:unknown}) { return this.auth.login(body.username,body.password,"admin"); }
  @UseGuards(AdminAuthGuard) @Get("me") me(@Req() request:{adminUser:unknown}) { return request.adminUser; }
  @UseGuards(AdminAuthGuard) @Post("logout") logout(@Req() request:{headers:{authorization:string}}) { return this.auth.logout(request.headers.authorization.slice(7)); }
  @UseGuards(AdminAuthGuard) @Post("change-password")
  changePassword(@Req() request:{adminUser:{id:string}},@Body() body:{currentPassword?:unknown;newPassword?:unknown}) { return this.auth.changePassword(request.adminUser.id,body.currentPassword,body.newPassword); }
  @UseGuards(SuperAdminAuthGuard,SuperAdminGuard) @Get("provisioned-accounts")
  listProvisionedStaffAccounts() { return this.auth.listProvisionedStaffAccounts(); }
  @UseGuards(SuperAdminAuthGuard,SuperAdminGuard) @Get("users") listUsers() { return this.auth.listAdministrators(); }
  @UseGuards(SuperAdminAuthGuard,SuperAdminGuard) @Post("users")
  createUser(@Req() request:{adminUser:{id:string}},@Body() body:{username?:unknown;displayName?:unknown;password?:unknown;role?:unknown}) { return this.auth.createAdministrator(request.adminUser.id,body); }
  @UseGuards(SuperAdminAuthGuard,SuperAdminGuard) @Patch("users/:id/status")
  setUserStatus(@Req() request:{adminUser:{id:string}},@Param("id") id:string,@Body() body:{status?:unknown}) { return this.auth.setAdministratorStatus(request.adminUser.id,id,body.status); }
}
