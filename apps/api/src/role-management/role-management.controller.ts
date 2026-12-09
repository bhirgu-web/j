import {
  BadRequestException,
  Body,
  Controller,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthGuard } from "../auth/auth.guard";
import type { PublicUser } from "../auth/auth.service";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { RoleManagementService } from "./role-management.service";
import { isTrustedAuthOrigin } from "../auth/auth-origin";

type AuthenticatedRequest = Request & { user?: PublicUser };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Controller("admin/users")
@UseGuards(AuthGuard, RolesGuard)
@Roles("super_admin")
export class RoleManagementController {
  constructor(private readonly roles: RoleManagementService) {}

  private assertTrustedOrigin(request: Request) {
    const configured = (process.env.WEB_ORIGIN ?? "").split(",").map((value) => value.trim()).filter(Boolean);
    if (!isTrustedAuthOrigin(request.headers.origin, configured, process.env.NODE_ENV)) {
      throw new BadRequestException("Request origin is not allowed.");
    }
  }

  @Post(":userId/roles")
  async changeRole(
    @Param("userId") userId: string,
    @Body() body: Record<string, unknown>,
    @Req() request: AuthenticatedRequest,
  ) {
    this.assertTrustedOrigin(request);
    if (!UUID_PATTERN.test(userId)) throw new BadRequestException("A valid user ID is required.");
    if (!request.user) throw new BadRequestException("Authenticated Super Admin required.");
    if (typeof body.roleCode !== "string" || typeof body.action !== "string") {
      throw new BadRequestException("roleCode and action are required.");
    }
    if (body.action !== "assign" && body.action !== "revoke") {
      throw new BadRequestException("action must be assign or revoke.");
    }
    return this.roles.changeRole(request.user.id, userId, body.roleCode, body.action);
  }
}
