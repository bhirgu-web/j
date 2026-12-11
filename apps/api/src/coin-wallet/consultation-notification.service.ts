import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

@Injectable()
export class ConsultationNotificationService {
  constructor(private readonly db: DatabaseService) {}

  async listForUser(userId: string) {
    const result = await this.db.query(
      `SELECT * FROM (
         SELECT n.id,n.read_at,n.created_at,e.event_type,e.payload,e.booking_id,e.session_id,b.booking_number
         FROM consultation_session_notifications n
         JOIN consultation_session_events e ON e.id=n.event_id
         JOIN bookings b ON b.id=e.booking_id
         WHERE n.recipient_user_id=$1
         UNION ALL
         SELECT n.id,n.read_at,n.created_at,n.event_type,n.payload,n.booking_id,
                NULL::uuid AS session_id,b.booking_number
         FROM consultation_booking_notifications n
         JOIN bookings b ON b.id=n.booking_id
         WHERE n.recipient_user_id=$1
       ) notifications
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      type: row.event_type,
      payload: row.payload,
      bookingId: row.booking_id,
      bookingNumber: row.booking_number,
      sessionId: row.session_id,
      createdAt: row.created_at,
      readAt: row.read_at,
    }));
  }

  async markRead(userId: string, notificationId: string) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(notificationId)) {
      throw new BadRequestException("Invalid notification ID.");
    }
    const sessionResult = await this.db.query(
      "UPDATE consultation_session_notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND recipient_user_id=$2 RETURNING id,read_at",
      [notificationId, userId],
    );
    const row = sessionResult.rows[0] ?? (await this.db.query(
      "UPDATE consultation_booking_notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND recipient_user_id=$2 RETURNING id,read_at",
      [notificationId, userId],
    )).rows[0];
    if (!row) throw new NotFoundException("Notification not found.");
    return { success: true, id: row.id, readAt: row.read_at };
  }
}
