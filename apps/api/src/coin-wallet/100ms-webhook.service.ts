import { BadRequestException, Injectable, UnauthorizedException } from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { resolveBookingProvider } from "./booking-provider-identity.service";

type ProviderEvent = {
  id?: unknown;
  type?: unknown;
  data?: unknown;
};

type EventData = {
  room_id?: unknown;
  session_id?: unknown;
  peer_id?: unknown;
  user_id?: unknown;
};

function constantTimeSecretMatch(expected: string, received: string): boolean {
  const left = Buffer.from(expected, "utf8");
  const right = Buffer.from(received, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

@Injectable()
export class OneHundredMsWebhookService {
  constructor(private readonly db: DatabaseService) {}

  async receive(input: { rawBody: Buffer; secretHeader: string }) {
    const secret = process.env.KPFJ_100MS_WEBHOOK_SECRET;
    if (!secret) {
      throw new UnauthorizedException("Webhook authentication is not configured.");
    }
    if (!input.secretHeader || !constantTimeSecretMatch(secret, input.secretHeader)) {
      throw new UnauthorizedException("Webhook authentication failed.");
    }
    if (!Buffer.isBuffer(input.rawBody) || input.rawBody.length === 0 || input.rawBody.length > 256 * 1024) {
      throw new BadRequestException("Invalid webhook body.");
    }

    let event: ProviderEvent;
    try {
      event = JSON.parse(input.rawBody.toString("utf8")) as ProviderEvent;
    } catch {
      throw new BadRequestException("Invalid webhook JSON.");
    }
    if (typeof event.id !== "string" || event.id.length < 1 || event.id.length > 200 ||
        typeof event.type !== "string" || event.type.length < 1 || event.type.length > 120 ||
        !event.data || typeof event.data !== "object" || Array.isArray(event.data)) {
      throw new BadRequestException("Invalid 100ms event envelope.");
    }

    const data = event.data as EventData;
    const roomId = typeof data.room_id === "string" ? data.room_id.slice(0, 200) : null;
    const providerSessionId = typeof data.session_id === "string" ? data.session_id.slice(0, 200) : null;
    const peerId = typeof data.peer_id === "string" ? data.peer_id.slice(0, 200) : null;
    const providerUserId = typeof data.user_id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.user_id)
      ? data.user_id
      : null;

    const client = await this.db.getPool().connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO consultation_100ms_webhook_events
          (provider_event_id,event_type,provider_room_id,provider_session_id,provider_peer_id,provider_user_id,processed_at)
         VALUES($1,$2,$3,$4,$5,$6,now())
         ON CONFLICT(provider_event_id) DO NOTHING
         RETURNING id`,
        [event.id, event.type, roomId, providerSessionId, peerId, providerUserId],
      );
      if (!inserted.rows[0]) {
        await client.query("COMMIT");
        return { received: true, duplicate: true };
      }

      // Bind the provider's runtime session on its authoritative open event.
      // Never overwrite an existing binding: delayed events from an older room session
      // must not replace the currently bound provider session.
      if (roomId && providerSessionId && event.type === "session.open.success") {
        await client.query(
          `UPDATE consultation_coin_sessions s
           SET provider_session_id=$2,updated_at=now()
           FROM bookings b
           WHERE b.id=s.booking_id
             AND s.provider='100ms' AND s.provider_room_id=$1
             AND s.provider_session_id IS NULL AND s.status='active'
             AND b.status='in_progress' AND b.provider_type='pandit'`,
          [roomId, providerSessionId],
        );
      }

      if (roomId && providerSessionId && peerId && (event.type === "peer.join.success" || event.type === "peer.leave.success")) {
        const session = await client.query<{
          id:string;booking_id:string;provider_type:"pandit"|"jyotishi"|null;
          pandit_profile_id:string|null;pandit_user_id:string|null;pandit_status:string|null;
          jyotishi_profile_id:string|null;jyotishi_user_id:string|null;jyotishi_status:string|null;
        }>(
          `SELECT s.id,b.id AS booking_id,b.provider_type,b.pandit_profile_id,
             pp.user_id AS pandit_user_id,pp.verification_status AS pandit_status,
             b.jyotishi_profile_id,jp.user_id AS jyotishi_user_id,jp.verification_status AS jyotishi_status
           FROM consultation_coin_sessions s JOIN bookings b ON b.id=s.booking_id
           LEFT JOIN pandit_profiles pp ON pp.id=b.pandit_profile_id
           LEFT JOIN jyotishi_profiles jp ON jp.id=b.jyotishi_profile_id
           WHERE s.provider='100ms' AND s.provider_room_id=$1 AND s.provider_session_id=$2 FOR UPDATE OF s,b`,
          [roomId, providerSessionId],
        );
        const sessionRow=session.rows[0];
        const provider=sessionRow?resolveBookingProvider({
          booking_id:sessionRow.booking_id,provider_type:sessionRow.provider_type,
          pandit_profile_id:sessionRow.pandit_profile_id,pandit_user_id:sessionRow.pandit_user_id,
          pandit_status:sessionRow.pandit_status,jyotishi_profile_id:sessionRow.jyotishi_profile_id,
          jyotishi_user_id:sessionRow.jyotishi_user_id,jyotishi_status:sessionRow.jyotishi_status,
        }):null;
        if (sessionRow && provider?.providerType==="pandit") {
          if (event.type === "peer.join.success") {
            await client.query(
              `INSERT INTO consultation_100ms_participants(session_id,provider_peer_id,provider_user_id,presence_status,joined_at,left_at,updated_at)
               VALUES($1,$2,$3,'joined',now(),NULL,now())
               ON CONFLICT(session_id,provider_peer_id) DO UPDATE
               SET provider_user_id=COALESCE(EXCLUDED.provider_user_id,consultation_100ms_participants.provider_user_id),
                   presence_status='joined',joined_at=COALESCE(consultation_100ms_participants.joined_at,now()),
                   left_at=NULL,updated_at=now()`,
              [sessionRow.id, peerId, providerUserId],
            );
          } else {
            await client.query(
              `INSERT INTO consultation_100ms_participants(session_id,provider_peer_id,provider_user_id,presence_status,left_at,updated_at)
               VALUES($1,$2,$3,'left',now(),now())
               ON CONFLICT(session_id,provider_peer_id) DO UPDATE
               SET provider_user_id=COALESCE(EXCLUDED.provider_user_id,consultation_100ms_participants.provider_user_id),
                   presence_status='left',left_at=now(),updated_at=now()`,
              [session.rows[0].id, peerId, providerUserId],
            );
          }
        }
      }

      // A peer leaving is not a consultation end: the other participant may still be present
      // or the departing peer may reconnect. Only definitive session/room end events close it.
      if (roomId && providerSessionId && (event.type === "session.close.success" || event.type === "room.end.success")) {
        const active = await client.query<{
          id:string;booking_id:string;provider_type:"pandit"|"jyotishi"|null;
          pandit_profile_id:string|null;pandit_user_id:string|null;pandit_status:string|null;
          jyotishi_profile_id:string|null;jyotishi_user_id:string|null;jyotishi_status:string|null;
        }>(
          `SELECT s.id,b.id AS booking_id,b.provider_type,b.pandit_profile_id,
             pp.user_id AS pandit_user_id,pp.verification_status AS pandit_status,
             b.jyotishi_profile_id,jp.user_id AS jyotishi_user_id,jp.verification_status AS jyotishi_status
           FROM consultation_coin_sessions s JOIN bookings b ON b.id=s.booking_id
           LEFT JOIN pandit_profiles pp ON pp.id=b.pandit_profile_id
           LEFT JOIN jyotishi_profiles jp ON jp.id=b.jyotishi_profile_id
           WHERE s.provider='100ms' AND s.provider_room_id=$1 AND s.provider_session_id=$2 AND s.status='active'
           FOR UPDATE OF s,b`,
          [roomId, providerSessionId],
        );
        for (const session of active.rows) {
          const provider=resolveBookingProvider({
            booking_id:session.booking_id,provider_type:session.provider_type,
            pandit_profile_id:session.pandit_profile_id,pandit_user_id:session.pandit_user_id,
            pandit_status:session.pandit_status,jyotishi_profile_id:session.jyotishi_profile_id,
            jyotishi_user_id:session.jyotishi_user_id,jyotishi_status:session.jyotishi_status,
          });
          if(provider?.providerType!=="pandit")continue;
          await client.query(
            `UPDATE consultation_coin_sessions
             SET status='ended',ended_at=COALESCE(ended_at,now()),
                 version=version+1,updated_at=now()
             WHERE id=$1 AND status='active'`,
            [session.id],
          );
          await client.query(
            "UPDATE bookings SET status='completed',updated_at=now() WHERE id=$1 AND status='in_progress'",
            [session.booking_id],
          );
          await client.query(
            "UPDATE consultation_100ms_participants SET presence_status='left',left_at=COALESCE(left_at,now()),updated_at=now() WHERE session_id=$1",
            [session.id],
          );
        }
      }

      await client.query("COMMIT");
      return { received: true, duplicate: false, eventType: event.type };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
