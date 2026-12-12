import { Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

export type PendingPandit = {
  id: string;
  user_id: string;
  public_name: string;
  email: string | null;
  bio: string | null;
  experience_years: number | null;
  verification_status: string;
  created_at: Date;
};

@Injectable()
export class PanditReviewService {
  constructor(private readonly database: DatabaseService) {}

  async listPending(): Promise<PendingPandit[]> {
    const result = await this.database.query<PendingPandit>(
      `SELECT profile.id, profile.user_id, profile.public_name, users.email,
              profile.bio, profile.experience_years, profile.verification_status,
              profile.created_at
       FROM pandit_profiles AS profile
       JOIN users ON users.id = profile.user_id
       WHERE profile.verification_status IN ('applied', 'under_review')
       ORDER BY profile.created_at ASC
       LIMIT 100`,
    );
    return result.rows;
  }

  async approve(profileId: string, reviewerId: string): Promise<{ id: string; userId: string }> {
    const result = await this.database.query<{ id: string; user_id: string }>(
      `WITH target AS (
         UPDATE pandit_profiles
         SET verification_status = 'verified',
             verified_at = now(),
             verified_by = $2,
             reviewed_at = now(),
             reviewed_by = $2,
             updated_at = now()
         WHERE id = $1
           AND user_id <> $2
           AND verification_status IN ('applied', 'under_review')
         RETURNING id, user_id
       ), role_assignment AS (
         INSERT INTO user_roles (user_id, role_id, assigned_by)
         SELECT target.user_id, roles.id, $2
         FROM target
         JOIN roles ON roles.code = 'pandit'
         ON CONFLICT (user_id, role_id) DO NOTHING
         RETURNING user_id
       ), audit AS (
         INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
         SELECT $2, target.user_id, 'pandit.approved', 'pandit_profile', target.id::text,
                'pandit.approved', jsonb_build_object('reviewer_user_id', $2)
         FROM target
         RETURNING id
       )
       SELECT id, user_id FROM target`,
      [profileId, reviewerId],
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Pending Pandit application not found.");
    return { id: row.id, userId: row.user_id };
  }

  async reject(profileId: string, reviewerId: string, reason: string): Promise<{ id: string; userId: string }> {
    const result = await this.database.query<{ id: string; user_id: string }>(
      `WITH target AS (
         UPDATE pandit_profiles
         SET verification_status = 'rejected',
             reviewed_at = now(),
             reviewed_by = $2,
             updated_at = now()
         WHERE id = $1
           AND user_id <> $2
           AND verification_status IN ('applied', 'under_review')
         RETURNING id, user_id
       ), audit AS (
         INSERT INTO audit_logs (actor_user_id, target_user_id, action, entity_type, entity_id, event_type, metadata)
         SELECT $2, target.user_id, 'pandit.rejected', 'pandit_profile', target.id::text,
                'pandit.rejected', jsonb_build_object('reason', $3)
         FROM target
         RETURNING id
       )
       SELECT id, user_id FROM target`,
      [profileId, reviewerId, reason],
    );
    const row = result.rows[0];
    if (!row) throw new NotFoundException("Pending Pandit application not found.");
    return { id: row.id, userId: row.user_id };
  }
}
