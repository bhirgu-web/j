import { BadRequestException, Body, Controller, Get, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { CustomerOtpService } from "./customer-otp.service";
import { CustomerAuthGuard } from "./customer-auth.guard";
import { AuthService } from "./auth.service";
import { DatabaseService } from "../database/database.service";

@Controller("customer/auth")
export class CustomerAuthController {
  constructor(private readonly otp: CustomerOtpService, private readonly auth: AuthService, private readonly database: DatabaseService) {}

  @Post("send-otp")
  sendOtp(@Body() body: { phoneNumber?: unknown }, @Req() request: { ip?: string }) {
    return this.otp.requestOtp(body.phoneNumber, request.ip ?? "");
  }

  @Post("verify-otp")
  verifyOtp(@Body() body: { phoneNumber?: unknown; otp?: unknown }) {
    return this.otp.verifyOtp(body.phoneNumber, body.otp);
  }

  @UseGuards(CustomerAuthGuard)
  @Get("me")
  async me(@Req() request: { customerUser: { id: string } }) {
    const result = await this.database.query(
      `SELECT u.id,u.phone_e164,u.display_name,cp.full_name,cp.preferred_language,cp.date_of_birth
       FROM users u JOIN customer_profiles cp ON cp.user_id=u.id WHERE u.id=$1`,
      [request.customerUser.id],
    );
    return result.rows[0];
  }

  @UseGuards(CustomerAuthGuard)
  @Patch("profile")
  async updateProfile(@Req() request: { customerUser: { id: string } }, @Body() body: { fullName?: unknown; preferredLanguage?: unknown; dateOfBirth?: unknown }) {
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const language = body.preferredLanguage === "en" ? "en" : body.preferredLanguage === "hi" ? "hi" : null;
    const dob = body.dateOfBirth === null || body.dateOfBirth === "" ? null : typeof body.dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dateOfBirth) ? body.dateOfBirth : undefined;
    if (fullName.length < 2 || fullName.length > 100 || !language || dob === undefined) throw new BadRequestException("Valid name, language and date of birth are required.");
    const result = await this.database.query(
      `UPDATE customer_profiles SET full_name=$1,preferred_language=$2,date_of_birth=$3,updated_at=now()
       WHERE user_id=$4 RETURNING id,user_id,full_name,preferred_language,date_of_birth`,
      [fullName, language, dob, request.customerUser.id],
    );
    return result.rows[0];
  }

  @UseGuards(CustomerAuthGuard)
  @Post("logout")
  logout(@Req() request: { headers: { authorization: string } }) {
    return this.auth.logout(request.headers.authorization.slice(7));
  }
}
