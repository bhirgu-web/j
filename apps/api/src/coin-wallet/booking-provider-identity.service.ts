import { Injectable, NotFoundException, ConflictException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

export type BookingProviderIdentity =
  | { providerType: "pandit"; profileId: string; userId: string; status: string }
  | { providerType: "jyotishi"; profileId: string; userId: string; status: string };

type ProviderRow = {
  booking_id: string;
  provider_type: "pandit" | "jyotishi" | null;
  pandit_profile_id: string | null;
  pandit_user_id: string | null;
  pandit_status: string | null;
  jyotishi_profile_id: string | null;
  jyotishi_user_id: string | null;
  jyotishi_status: string | null;
};

export function resolveBookingProvider(row: ProviderRow): BookingProviderIdentity | null {
  if (row.provider_type === null && !row.pandit_profile_id && !row.jyotishi_profile_id) return null;
  if (
    row.provider_type === "pandit" &&
    row.pandit_profile_id &&
    row.pandit_user_id &&
    !row.jyotishi_profile_id &&
    !row.jyotishi_user_id
  ) {
    return { providerType: "pandit", profileId: row.pandit_profile_id, userId: row.pandit_user_id, status: row.pandit_status ?? "unknown" };
  }
  if (
    row.provider_type === "jyotishi" &&
    row.jyotishi_profile_id &&
    row.jyotishi_user_id &&
    !row.pandit_profile_id &&
    !row.pandit_user_id
  ) {
    return { providerType: "jyotishi", profileId: row.jyotishi_profile_id, userId: row.jyotishi_user_id, status: row.jyotishi_status ?? "unknown" };
  }
  throw new ConflictException("Booking professional ownership is inconsistent; access is denied pending reconciliation.");
}

@Injectable()
export class BookingProviderIdentityService {
  constructor(private readonly db: DatabaseService) {}

  async getForBooking(bookingId: string): Promise<BookingProviderIdentity | null> {
    const result = await this.db.query<ProviderRow>(
      `SELECT b.id AS booking_id, b.provider_type, b.pandit_profile_id,
              pp.user_id AS pandit_user_id, pp.verification_status AS pandit_status,
              b.jyotishi_profile_id, jp.user_id AS jyotishi_user_id,
              jp.verification_status AS jyotishi_status
         FROM bookings b
         LEFT JOIN pandit_profiles pp ON pp.id = b.pandit_profile_id
         LEFT JOIN jyotishi_profiles jp ON jp.id = b.jyotishi_profile_id
        WHERE b.id = $1`,
      [bookingId],
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Consultation booking not found.");
    return resolveBookingProvider(row);
  }
}
