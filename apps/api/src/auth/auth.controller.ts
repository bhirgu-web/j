import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";

const COOKIE_NAME = "kpf_session";
const COOKIE_MAX_AGE = 14 * 24 * 60 * 60 * 1000;

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private readSession(request: Request): string | undefined {
    const cookieHeader = request.headers.cookie ?? "";
    for (const part of cookieHeader.split(";")) {
      const [name, ...value] = part.trim().split("=");
      if (name === COOKIE_NAME) return decodeURIComponent(value.join("="));
    }
    return undefined;
  }

  private setSessionCookie(response: Response, token: string) {
    const secure = process.env.NODE_ENV === "production" ? " Secure;" : "";
    response.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${Math.floor(COOKIE_MAX_AGE / 1000)}`,
    );
  }

  private clearSessionCookie(response: Response) {
    const secure = process.env.NODE_ENV === "production" ? " Secure;" : "";
    response.setHeader(
      "Set-Cookie",
      `${COOKIE_NAME}=; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=0`,
    );
  }

  /**
   * These endpoints create, rotate, or revoke cookie-backed sessions.
   * Missing Origin is rejected (not silently trusted); production must
   * explicitly configure WEB_ORIGIN as a comma-separated exact allowlist.
   */
  private assertTrustedOrigin(request: Request) {
    const origin = request.headers.origin;
    if (typeof origin !== "string" || origin.length === 0 || origin === "null") {
      throw new ForbiddenException("A trusted request origin is required.");
    }

    const configured = (process.env.WEB_ORIGIN ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const developmentOrigins = process.env.NODE_ENV === "production"
      ? []
      : ["http://localhost:3000", "http://127.0.0.1:3000"];
    const allowedOrigins = [...configured, ...developmentOrigins];

    if (!allowedOrigins.includes(origin)) {
      throw new ForbiddenException("Request origin is not allowed.");
    }
  }

  @Post("register/customer")
  async registerCustomer(
    @Body() body: Record<string, unknown>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      throw new BadRequestException("Email and password are required.");
    }
    await this.auth.logout(this.readSession(request));
    const result = await this.auth.registerCustomer(
      body.email,
      body.password,
      request.ip ?? "unknown",
      request.headers["user-agent"],
    );
    this.setSessionCookie(response, result.sessionToken);
    return {
      user: result.user,
      expiresAt: result.expiresAt,
      notice: "Email verification is not yet enabled. Verify your email before using sensitive account features.",
    };
  }

  @Post("login")
  async login(
    @Body() body: Record<string, unknown>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    if (typeof body.email !== "string" || typeof body.password !== "string") {
      throw new BadRequestException("Email and password are required.");
    }
    await this.auth.logout(this.readSession(request));
    const result = await this.auth.login(
      body.email,
      body.password,
      request.ip ?? "unknown",
      request.headers["user-agent"],
    );
    this.setSessionCookie(response, result.sessionToken);
    return {
      user: result.user,
      expiresAt: result.expiresAt,
      notice: result.user.emailVerified ? undefined : "Email is not verified.",
    };
  }

  @Post("logout")
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    this.assertTrustedOrigin(request);
    await this.auth.logout(this.readSession(request));
    this.clearSessionCookie(response);
    return { success: true };
  }

  @Get("me")
  async me(@Req() request: Request) {
    const user = await this.auth.getUserBySession(this.readSession(request));
    if (!user) throw new UnauthorizedException("Authentication required.");
    return { user };
  }
}
