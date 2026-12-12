import { ConflictException, Injectable } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

export type PanditApplicationInput = {
  publicName: string;
  bio?: string;
  experienceYears?: number;
};

@Injectable()
export class PanditApplicationService {
  constructor(private readonly database: DatabaseService) {}

  async getMine(userId: string) {
    const result = await this.database.query<{
      id: string;
      public_name: string;
      bio: string | null;
      experience_years: number | null;
      verification_status: string;
      created_at: Date;
      reviewed_at: Date | null;
    }>(
      `SELECT id, public_name, bio, experience_years, verification_status,
              created_at, reviewed_at
       FROM pandit_profiles
       WHERE user_id = $1
       LIMIT 1`,
      [userId],
    );
    return result.rows[0] ?? null;
  }

  async apply(userId: string, input: PanditApplicationInput) {
    try {
      const result = await this.database.query<{
        id: string;
        public_name: string;
        verification_status: string;
        created_at: Date;
      }>(
        `INSERT INTO pandit_profiles
           (user_id, public_name, bio, experience_years, verification_status)
         VALUES ($1, $2, $3, $4, 'applied')
         RETURNING id, public_name, verification_status, created_at`,
        [userId, input.publicName, input.bio ?? null, input.experienceYears ?? null],
      );
      return result.rows[0];
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === "23505") {
        throw new ConflictException("A Pandit application already exists for this account.");
      }
      throw error;
    }
  }
}
