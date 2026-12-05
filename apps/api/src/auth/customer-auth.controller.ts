import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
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
    const dob = body.dateOfBirth === null || body.dateOfBirth === "" ? null : typeof body.dateOfBirth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dateOfBirth) && !Number.isNaN(Date.parse(body.dateOfBirth)) && new Date(body.dateOfBirth).toISOString().slice(0,10) === body.dateOfBirth ? body.dateOfBirth : undefined;
    if (fullName.length < 2 || fullName.length > 100 || !language || dob === undefined) throw new BadRequestException("Valid name, language and date of birth are required.");
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `UPDATE customer_profiles SET full_name=$1,preferred_language=$2,date_of_birth=$3,updated_at=now()
         WHERE user_id=$4 RETURNING id,user_id,full_name,preferred_language,date_of_birth`,
        [fullName, language, dob, request.customerUser.id],
      );
      await client.query("UPDATE users SET display_name=$1,updated_at=now() WHERE id=$2", [fullName, request.customerUser.id]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }

  private normalizeAddressPhone(value: unknown): string {
    if (typeof value !== "string") throw new BadRequestException("Valid Indian mobile number is required.");
    const digits = value.replace(/[\s()-]/g, "").replace(/^\+/, "");
    const national = digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
    if (!/^[6-9][0-9]{9}$/.test(national)) throw new BadRequestException("Enter a valid 10-digit Indian mobile number.");
    return `+91${national}`;
  }

  private validateAddress(body: Record<string, unknown>) {
    const recipientName = typeof body.recipientName === "string" ? body.recipientName.trim() : "";
    const addressLine1 = typeof body.addressLine1 === "string" ? body.addressLine1.trim() : "";
    const state = typeof body.state === "string" ? body.state.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const pinCode = typeof body.pinCode === "string" ? body.pinCode.trim() : "";
    if (recipientName.length < 2 || recipientName.length > 100 || !addressLine1 || addressLine1.length > 200 || !state || state.length > 80 || !city || city.length > 80 || !/^[0-9]{6}$/.test(pinCode)) {
      throw new BadRequestException("Recipient, address, state, city and valid 6-digit PIN code are required.");
    }
    return {
      label: typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 40) : "घर",
      recipientName, phone: this.normalizeAddressPhone(body.phoneNumber),
      addressLine1, addressLine2: typeof body.addressLine2 === "string" ? body.addressLine2.trim().slice(0, 200) : null,
      landmark: typeof body.landmark === "string" ? body.landmark.trim().slice(0, 120) : null,
      state, district: typeof body.district === "string" ? body.district.trim().slice(0, 80) : null,
      city, pinCode, isDefault: body.isDefault === true,
    };
  }

  @UseGuards(CustomerAuthGuard)
  @Get("addresses")
  async listAddresses(@Req() request: { customerUser: { id: string } }) {
    const result = await this.database.query(
      `SELECT a.id,a.label,a.recipient_name,a.phone_e164,a.address_line1,a.address_line2,a.landmark,
              a.state,a.district,a.city,a.pin_code,a.is_default
       FROM customer_addresses a JOIN customer_profiles cp ON cp.id=a.customer_id
       WHERE cp.user_id=$1 ORDER BY a.is_default DESC,a.created_at DESC`,
      [request.customerUser.id],
    );
    return result.rows;
  }

  @UseGuards(CustomerAuthGuard)
  @Post("addresses")
  async createAddress(@Req() request: { customerUser: { id: string } }, @Body() body: Record<string, unknown>) {
    const address = this.validateAddress(body);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const profile = await client.query<{ id: string }>("SELECT id FROM customer_profiles WHERE user_id=$1 FOR UPDATE", [request.customerUser.id]);
      if (!profile.rows[0]) throw new BadRequestException("Customer profile not found.");
      if (address.isDefault) await client.query("UPDATE customer_addresses SET is_default=false,updated_at=now() WHERE customer_id=$1", [profile.rows[0].id]);
      const result = await client.query(
        `INSERT INTO customer_addresses(customer_id,label,recipient_name,phone_e164,address_line1,address_line2,landmark,state,district,city,pin_code,is_default)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING id,label,recipient_name,phone_e164,address_line1,address_line2,landmark,state,district,city,pin_code,is_default`,
        [profile.rows[0].id,address.label,address.recipientName,address.phone,address.addressLine1,address.addressLine2,address.landmark,address.state,address.district,address.city,address.pinCode,address.isDefault],
      );
      if (address.isDefault) await client.query("UPDATE customer_addresses SET is_default=false WHERE customer_id=$1 AND id<>$2", [profile.rows[0].id,result.rows[0].id]);
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }

  @UseGuards(CustomerAuthGuard)
  @Patch("addresses/:id")
  async updateAddress(@Req() request: { customerUser: { id: string } }, @Param("id") id: string, @Body() body: Record<string, unknown>) {
    const address = this.validateAddress(body);
    const client = await this.database.getPool().connect();
    try {
      await client.query("BEGIN");
      const profile = await client.query<{ id: string }>("SELECT id FROM customer_profiles WHERE user_id=$1 FOR UPDATE", [request.customerUser.id]);
      if (!profile.rows[0]) throw new BadRequestException("Customer profile not found.");
      const owned = await client.query("SELECT id FROM customer_addresses WHERE id=$1 AND customer_id=$2 FOR UPDATE", [id,profile.rows[0].id]);
      if (!owned.rowCount) throw new BadRequestException("Address not found.");
      if (address.isDefault) await client.query("UPDATE customer_addresses SET is_default=false,updated_at=now() WHERE customer_id=$1", [profile.rows[0].id]);
      const result = await client.query(
        `UPDATE customer_addresses SET label=$1,recipient_name=$2,phone_e164=$3,address_line1=$4,address_line2=$5,landmark=$6,
          state=$7,district=$8,city=$9,pin_code=$10,is_default=$11,updated_at=now()
         WHERE id=$12 AND customer_id=$13
         RETURNING id,label,recipient_name,phone_e164,address_line1,address_line2,landmark,state,district,city,pin_code,is_default`,
        [address.label,address.recipientName,address.phone,address.addressLine1,address.addressLine2,address.landmark,address.state,address.district,address.city,address.pinCode,address.isDefault,id,profile.rows[0].id],
      );
      await client.query("COMMIT");
      return result.rows[0];
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  }

  @UseGuards(CustomerAuthGuard)
  @Delete("addresses/:id")
  async deleteAddress(@Req() request: { customerUser: { id: string } }, @Param("id") id: string) {
    const result = await this.database.query(
      `DELETE FROM customer_addresses a USING customer_profiles cp
       WHERE a.id=$1 AND a.customer_id=cp.id AND cp.user_id=$2 RETURNING a.id`,
      [id,request.customerUser.id],
    );
    if (!result.rowCount) throw new BadRequestException("Address not found.");
    return { success: true };
  }

  @UseGuards(CustomerAuthGuard)
  @UseGuards(CustomerAuthGuard)
  @Post("logout")
  logout(@Req() request: { headers: { authorization?: string } }) {
    const authorization = request.headers.authorization;
    if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
      throw new BadRequestException("Customer session is required.");
    }
    return this.auth.logout(authorization.slice(7));
  }
}
