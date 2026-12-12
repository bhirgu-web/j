import { Body, Controller, Get, Post, Req, UseGuards, BadRequestException } from "@nestjs/common";
import { CustomerAuthGuard } from "../auth/customer-auth.guard";
import { CustomerConsentService } from "./customer-consent.service";
import { AstrologyResourceScope, AstrologyResourceType } from "./customer-consent.policy";

function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new BadRequestException("A JSON object is required.");
  return value as Record<string, unknown>;
}
function exactKeys(body: Record<string, unknown>, keys: string[]) {
  const extra = Object.keys(body).filter(key => !keys.includes(key));
  if (extra.length) throw new BadRequestException(`Unexpected field(s): ${extra.join(", ")}.`);
}
function nonEmpty(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > 500) throw new BadRequestException(`${field} is required.`);
  return value.trim();
}
const resourceTypes: AstrologyResourceType[] = ["kundli", "consultation", "prediction", "remedy"];
const roles = ["pandit", "jyotishi"] as const;

@Controller("astrology/customer/consents")
@UseGuards(CustomerAuthGuard)
export class CustomerConsentController {
  constructor(private readonly consents: CustomerConsentService) {}

  @Get()
  list(@Req() request: { customerUser: { id: string } }) {
    return this.consents.listCustomerConsents(request.customerUser.id);
  }

  @Post()
  grant(@Req() request: { customerUser: { id: string } }, @Body() value: unknown) {
    const body = objectBody(value);
    exactKeys(body, ["practitionerId", "practitionerRole", "resourceType", "resourceId", "scope", "expiresAtUtc", "purpose"]);
    if (!roles.includes(body.practitionerRole as typeof roles[number])) throw new BadRequestException("practitionerRole must be pandit or jyotishi.");
    if (!resourceTypes.includes(body.resourceType as AstrologyResourceType)) throw new BadRequestException("Unsupported resourceType.");
    const resourceType = body.resourceType as AstrologyResourceType;
    const expectedScope: Record<AstrologyResourceType, AstrologyResourceScope> = {
      kundli: "kundli:read", consultation: "consultation:read",
      prediction: "prediction:read", remedy: "remedy:read",
    };
    if (body.scope !== expectedScope[resourceType]) throw new BadRequestException("Scope must match the selected resource type.");
    if (body.resourceId !== undefined && body.resourceId !== null && (typeof body.resourceId !== "string" || !body.resourceId.trim())) {
      throw new BadRequestException("resourceId must be a non-empty string when supplied.");
    }
    if (body.expiresAtUtc !== undefined && body.expiresAtUtc !== null && typeof body.expiresAtUtc !== "string") {
      throw new BadRequestException("expiresAtUtc must be an ISO timestamp.");
    }
    return this.consents.grantConsent({
      actor: { id: request.customerUser.id, role: "customer" },
      customerId: request.customerUser.id,
      practitionerId: nonEmpty(body.practitionerId, "practitionerId"),
      practitionerRole: body.practitionerRole as typeof roles[number],
      resourceType, resourceId: body.resourceId as string | null | undefined,
      scopes: [expectedScope[resourceType]],
      expiresAtUtc: body.expiresAtUtc as string | null | undefined,
      purpose: nonEmpty(body.purpose, "purpose"),
    });
  }

  @Post("revoke")
  revoke(@Req() request: { customerUser: { id: string } }, @Body() value: unknown) {
    const body = objectBody(value);
    exactKeys(body, ["consentId", "reason"]);
    return this.consents.revokeConsent({
      actor: { id: request.customerUser.id, role: "customer" },
      customerId: request.customerUser.id,
      consentId: nonEmpty(body.consentId, "consentId"),
      reason: nonEmpty(body.reason, "reason"),
    });
  }
}
