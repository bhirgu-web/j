import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, TooManyRequestsException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

type ChatActor={kind:"customer"|"pandit";userId:string};
type SessionRow={session_id:string;booking_id:string;customer_id:string;pandit_user_id:string;session_status:string;booking_status:string};

@Injectable()
export class ConsultationChatService {
  constructor(private readonly db:DatabaseService){}

  private async getAuthorizedSession(actor:ChatActor,bookingId:string,lock=false):Promise<SessionRow>{
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId))throw new BadRequestException("Invalid booking ID.");
    const result=await this.db.query<SessionRow>(
      `SELECT s.id AS session_id,b.id AS booking_id,b.customer_id,p.user_id AS pandit_user_id,
              s.status AS session_status,b.status AS booking_status
       FROM consultation_coin_sessions s
       JOIN bookings b ON b.id=s.booking_id
       JOIN pandit_profiles p ON p.id=b.pandit_profile_id
       WHERE b.id=$1`,[bookingId]);
    const row=result.rows[0];
    if(!row)throw new NotFoundException("Consultation session not found.");
    if(actor.kind==="customer"&&row.customer_id!==actor.userId)throw new ForbiddenException("This consultation does not belong to your account.");
    if(actor.kind==="pandit"&&row.pandit_user_id!==actor.userId)throw new ForbiddenException("This consultation is not assigned to your Pandit account.");
    if(row.session_status!=="active"||row.booking_status!=="in_progress")throw new ConflictException("Chat is available only while this consultation is active.");
    return row;
  }

  async list(actor:ChatActor,bookingId:string){
    const session=await this.getAuthorizedSession(actor,bookingId);
    const result=await this.db.query(
      `SELECT id,sender_role,message_text,created_at
       FROM consultation_chat_messages
       WHERE session_id=$1
       ORDER BY created_at DESC,id DESC
       LIMIT 100`,[session.session_id]);
    return result.rows.reverse().map((row)=>({id:row.id,senderRole:row.sender_role,text:row.message_text,createdAt:row.created_at}));
  }

  async send(actor:ChatActor,bookingId:string,input:unknown){
    const text=typeof input==="string"?input.trim():"";
    if(!text||text.length>2000||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text))throw new BadRequestException("Message 1 से 2000 characters का होना चाहिए।");
    const patterns=[
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
      /(?:https?:\/\/)?(?:wa\.me|whatsapp\.com|t\.me|telegram\.me)\b/i,
      /(?:whats\s*app|telegram|फोन|मोबाइल|mobile|phone)\s*(?:नंबर|number|no\.?|:)?\s*[:=-]?\s*(?:\+?\d[\d\s().-]{7,}\d)/i,
      /(?:^|\D)(?:\+?91[\s-]?)?[6-9]\d{9}(?:\D|$)/,
      /@[a-z0-9_]{3,}/i
    ];
    if(patterns.some((pattern)=>pattern.test(text)))throw new BadRequestException("Privacy सुरक्षा के लिए mobile number, email, messaging handle या बाहरी contact link साझा नहीं कर सकते। कृपया यहीं platform पर बात करें।");
    const session=await this.getAuthorizedSession(actor,bookingId);
    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      const locked=await client.query<SessionRow>(
        `SELECT s.id AS session_id,b.id AS booking_id,b.customer_id,p.user_id AS pandit_user_id,
                s.status AS session_status,b.status AS booking_status
         FROM consultation_coin_sessions s JOIN bookings b ON b.id=s.booking_id
         JOIN pandit_profiles p ON p.id=b.pandit_profile_id
         WHERE b.id=$1 FOR UPDATE OF s,b`,[bookingId]);
      const row=locked.rows[0];
      if(!row)throw new NotFoundException("Consultation session not found.");
      if(actor.kind==="customer"&&row.customer_id!==actor.userId)throw new ForbiddenException("This consultation does not belong to your account.");
      if(actor.kind==="pandit"&&row.pandit_user_id!==actor.userId)throw new ForbiddenException("This consultation is not assigned to your Pandit account.");
      if(row.session_status!=="active"||row.booking_status!=="in_progress")throw new ConflictException("Chat is available only while this consultation is active.");
      if(row.session_id!==session.session_id)throw new ConflictException("Consultation session changed. Refresh and retry.");
      const count=await client.query<{count:string}>(
        "SELECT count(*)::text AS count FROM consultation_chat_messages WHERE session_id=$1 AND sender_user_id=$2 AND created_at>now()-interval '1 minute'",
        [row.session_id,actor.userId]);
      if(Number(count.rows[0]?.count??0)>=20)throw new TooManyRequestsException("एक मिनट में अधिकतम 20 messages भेज सकते हैं।");
      const inserted=await client.query(
        `INSERT INTO consultation_chat_messages(session_id,booking_id,sender_user_id,sender_role,message_text)
         VALUES($1,$2,$3,$4,$5) RETURNING id,sender_role,message_text,created_at`,
        [row.session_id,row.booking_id,actor.userId,actor.kind,text]);
      await client.query("COMMIT");
      const m=inserted.rows[0];
      return {id:m.id,senderRole:m.sender_role,text:m.message_text,createdAt:m.created_at};
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }
}
