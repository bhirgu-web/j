import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { AdminAuthGuard } from "./admin-auth.guard";

@Controller("admin/auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("login")
  login(@Body() body: { username?: unknown; password?: unknown }) {
    return this.auth.login(body.username, body.password);
  }

  @UseGuards(AdminAuthGuard)
  @Get("me")
  me(@Req() request: { adminUser: unknown }) {
    return request.adminUser;
  }

  @UseGuards(AdminAuthGuard)
  @Post("change-password")
  changePassword(
    @Req() request: { adminUser: { id: string } },
    @Body() body: { currentPassword?: unknown; newPassword?: unknown },
  ) {
    return this.auth.changePassword(request.adminUser.id, body.currentPassword, body.newPassword);
  }
}
