import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthGuard } from "./auth.guard";
import type { PublicUser } from "./auth.service";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";
import { isTrustedAuthOrigin } from "./auth-origin";
import { AdminMfaRecoveryService } from "./admin-mfa-recovery.service";

type AuthenticatedRequest = Request & { user?: PublicUser };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Controller("admin/mfa/recovery-requests")
@UseGuards(AuthGuard, RolesGuard)
@Roles("super_admin")
export class AdminMfaRecoveryController {
  constructor(private readonly recovery: AdminMfaRecoveryService) {}

  private assertTrustedOrigin(request: Request) {
    const configured = (process.env.WEB_ORIGIN ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    if (!isTrustedAuthOrigin(request.headers.origin, configured, process.env.NODE_ENV)) {
      throw new BadRequestException("Request origin is not allowed.");
    }
  }

  private user(request: AuthenticatedRequest) {
    if (!request.user) throw new BadRequestException("Authenticated Super Admin required.");
    return request.user;
  }

  @Header("Cache-Control", "no-store, private")
  @Get("pending")
  pending(@Req() request: AuthenticatedRequest) {
    return this.recovery.listPending(this.user(request));
  }

  @Header("Cache-Control", "no-store, private")
  @Post(":userId/request")
  async requestRecovery(
    @Param("userId") userId: string,
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    if (!UUID_PATTERN.test(userId)) throw new BadRequestException("A valid target user ID is required.");
    if (typeof body.reason !== "string") throw new BadRequestException("A recovery reason is required.");
    return this.recovery.request(this.user(request), userId, body.reason);
  }

  @Header("Cache-Control", "no-store, private")
  @Post(":requestId/approve")
  approve(@Param("requestId") requestId: string, @Req() request: AuthenticatedRequest) {
    this.assertTrustedOrigin(request);
    if (!UUID_PATTERN.test(requestId)) throw new BadRequestException("A valid request ID is required.");
    return this.recovery.decide(this.user(request), requestId, "approve");
  }

  @Header("Cache-Control", "no-store, private")
  @Post(":requestId/reject")
  reject(
    @Param("requestId") requestId: string,
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    if (!UUID_PATTERN.test(requestId)) throw new BadRequestException("A valid request ID is required.");
    if (typeof body.reason !== "string") throw new BadRequestException("A rejection reason is required.");
    return this.recovery.decide(this.user(request), requestId, "reject", body.reason);
  }
}
