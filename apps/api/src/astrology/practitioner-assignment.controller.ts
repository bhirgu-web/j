import { Body, Controller, Post, Req, UseGuards, BadRequestException, ForbiddenException } from "@nestjs/common";
import { ProfessionalPortalAuthGuard } from "../auth/professional-portal-auth.guard";
import { CustomerConsentService } from "./customer-consent.service";
import { AstrologyResourceType } from "./customer-consent.policy";

function parseBody(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new BadRequestException("A JSON object is required.");
  const body = value as Record<string, unknown>;
  const extra = Object.keys(body).filter(key => !allowed.includes(key));
  if (extra.length) throw new BadRequestException(`Unexpected field(s): ${extra.join(", ")}.`);
  return body;
}
function required(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > 500) throw new BadRequestException(`${name} is required.`);
  return value.trim();
}
const resources: AstrologyResourceType[] = ["kundli", "consultation", "prediction", "remedy"];

function adminActor(user: { id: string; roles: string[] }) {
  if (user.roles.includes("super_admin")) return { id: user.id, role: "super_admin" as const };
  if (user.roles.includes("admin") && !user.roles.includes("super_admin")) return { id: user.id, role: "admin" as const };
  throw new ForbiddenException("Admin or Super Admin role required.");
}


@Controller("astrology/admin/practitioner-assignments")
@UseGuards(ProfessionalPortalAuthGuard)
export class PractitionerAssignmentController {
  constructor(private readonly consents: CustomerConsentService) {}

  @Post()
  create(@Req() request: { adminUser: { id: string; roles: string[] } }, @Body() value: unknown) {
    const body = parseBody(value, ["customerId", "practitionerId", "practitionerRole", "resourceType", "resourceId", "reason"]);
    if (body.practitionerRole !== "pandit" && body.practitionerRole !== "jyotishi") throw new BadRequestException("practitionerRole must be pandit or jyotishi.");
    if (!resources.includes(body.resourceType as AstrologyResourceType)) throw new BadRequestException("Unsupported resourceType.");
    return this.consents.createAssignment({
      actor: adminActor(request.adminUser),
      customerId: required(body.customerId, "customerId"),
      practitionerId: required(body.practitionerId, "practitionerId"),
      practitionerRole: body.practitionerRole,
      resourceType: body.resourceType as AstrologyResourceType,
      resourceId: body.resourceId as string | null | undefined,
      reason: required(body.reason, "reason"),
    });
  }

  @Post("end")
  end(@Req() request: { adminUser: { id: string; roles: string[] } }, @Body() value: unknown) {
    const body = parseBody(value, ["assignmentId", "reason"]);
    return this.consents.endAssignment({
      actor: { id: request.adminUser.id, role: request.adminUser.roles.includes("super_admin") ? "super_admin" : "admin" },
      assignmentId: required(body.assignmentId, "assignmentId"),
      reason: required(body.reason, "reason"),
    });
  }
}
