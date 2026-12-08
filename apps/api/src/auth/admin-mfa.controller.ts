import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthGuard } from "./auth.guard";
import { AdminMfaService } from "./admin-mfa.service";
import { PublicUser } from "./auth.service";
import { ForbiddenException } from "@nestjs/common";

type AuthenticatedRequest = Request & { user?: PublicUser };

function sessionToken(request: Request): string {
  for (const part of (request.headers.cookie ?? "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== "kpf_session") continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      break;
    }
  }
  return "";
}

@Controller("auth/admin/mfa")
@UseGuards(AuthGuard)
export class AdminMfaController {
  constructor(private readonly mfa: AdminMfaService) {}

  private assertTrustedOrigin(request: Request) {
    const origin = request.headers.origin;
    const configured = (process.env.WEB_ORIGIN ?? "").split(",").map((v) => v.trim()).filter(Boolean);
    const dev = process.env.NODE_ENV === "production" ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"];
    if (!origin || origin === "null" || ![...configured, ...dev].includes(origin)) {
      throw new ForbiddenException("Request origin is not allowed.");
    }
  }

  private user(request: AuthenticatedRequest): PublicUser {
    if (!request.user) throw new BadRequestException("Authenticated account required.");
    return request.user;
  }

  @Get("status")
  async status(@Req() request: AuthenticatedRequest) {
    return this.mfa.status(this.user(request));
  }

  @Post("enroll")
  async enroll(@Req() request: AuthenticatedRequest) {
    this.assertTrustedOrigin(request);
    return this.mfa.beginEnrollment(this.user(request));
  }

  @Post("confirm")
  async confirm(
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    if (typeof body.code !== "string") throw new BadRequestException("A six-digit code is required.");
    return this.mfa.confirmEnrollment(this.user(request), body.code, sessionToken(request));
  }

  @Post("verify")
  async verify(
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    if (typeof body.code !== "string") throw new BadRequestException("A six-digit code is required.");
    return this.mfa.verifyLogin(this.user(request), body.code, sessionToken(request));
  }

  @Post("recovery")
  async recovery(
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    if (typeof body.code !== "string" || body.code.length > 64) {
      throw new BadRequestException("A recovery code is required.");
    }
    return this.mfa.redeemRecoveryCode(this.user(request), body.code, sessionToken(request));
  }
}
