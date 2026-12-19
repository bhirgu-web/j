import { SetMetadata } from "@nestjs/common";

export const ROLE_METADATA_KEY = "karma-phal:required-roles";

export const PLATFORM_ROLES = [
  "customer",
  "pandit",
  "jyotishi",
  "reviewer",
  "support",
  "finance",
  "admin",
  "super_admin",
] as const;

export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export function Roles(...roles: PlatformRole[]) {
  if (roles.length === 0) {
    throw new Error("Roles decorator requires at least one role");
  }

  return SetMetadata(ROLE_METADATA_KEY, [...new Set(roles)]);
}
