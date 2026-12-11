import { ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { createHmac, randomUUID } from "node:crypto";
import { DatabaseService } from "../database/database.service";
import { resolveBookingProvider } from "./booking-provider-identity.service";

type Actor={kind:"customer"|"pandit";userId:string};
type SessionRow={id:string;booking_id:string;customer_id:string;provider_type:"pandit"|"jyotishi"|null;pandit_profile_id:string|null;pandit_user_id:string|null;pandit_status:string|null;jyotishi_profile_id:string|null;jyotishi_user_id:string|null;jyotishi_status:string|null;consultation_mode:"video"|"audio"|"chat";status:string;provider_room_id:string|null;provider_room_name:string|null};

function base64url(value:Buffer|string){return Buffer.from(value).toString("base64url");}
function signJwt(payload:Record<string,unknown>,secret:string){
  const header=base64url(JSON.stringify({alg:"HS256",typ:"JWT"}));
  const body=base64url(JSON.stringify(payload));
  const input=header+"."+body;
  return input+"."+createHmac("sha256",secret).update(input).digest("base64url");
}

@Injectable()
export class OneHundredMsProviderService {
  constructor(private readonly db:DatabaseService){}

  private config(){
    if(process.env.KPFJ_100MS_CALLS_ENABLED!=="true")throw new ServiceUnavailableException("Video/audio consultations are not enabled in this environment yet.");
    const accessKey=process.env.KPFJ_100MS_ACCESS_KEY;
    const secret=process.env.KPFJ_100MS_APP_SECRET;
    const templateId=process.env.KPFJ_100MS_TEMPLATE_ID;
    const webhookSecret=process.env.KPFJ_100MS_WEBHOOK_SECRET;
    if(!accessKey||!secret||!templateId||!webhookSecret)throw new ServiceUnavailableException("100ms provider, room template, and webhook authentication must all be configured before calls can start.");
    return {accessKey,secret,templateId};
  }

  private managementToken(accessKey:string,secret:string){
    const now=Math.floor(Date.now()/1000);
    return signJwt({access_key:accessKey,type:"management",version:2,jti:randomUUID(),iat:now,nbf:now,exp:now+300},secret);
  }

  private async createRoom(accessKey:string,secret:string,templateId:string,sessionId:string){
    const roomName="kpfj-"+sessionId;
    const response=await fetch("https://api.100ms.live/v2/rooms",{
      method:"POST",
      headers:{Authorization:"Bearer "+this.managementToken(accessKey,secret),"Content-Type":"application/json"},
      body:JSON.stringify({name:roomName,description:"Karma Phal Jyotish consultation session",template_id:templateId,region:"in"}),
      signal:AbortSignal.timeout(10000),
    });
    if(!response.ok)throw new ServiceUnavailableException("100ms room provisioning failed; consultation join is unavailable.");
    const body=await response.json() as {id?:string};
    if(!body.id)throw new ServiceUnavailableException("100ms did not return a room identifier.");
    return {id:body.id,name:roomName};
  }

  async issueJoinToken(actor:Actor,bookingId:string){
    const {accessKey,secret,templateId}=this.config();
    const client=await this.db.getPool().connect();
    try{
      await client.query("BEGIN");
      const result=await client.query<SessionRow>(
        `SELECT s.id,s.booking_id,s.customer_id,b.provider_type,b.pandit_profile_id,
          pp.user_id AS pandit_user_id,pp.verification_status AS pandit_status,
          b.jyotishi_profile_id,jp.user_id AS jyotishi_user_id,jp.verification_status AS jyotishi_status,
          s.consultation_mode,s.status,s.provider_room_id,s.provider_room_name
         FROM consultation_coin_sessions s
         JOIN bookings b ON b.id=s.booking_id
         LEFT JOIN pandit_profiles pp ON pp.id=b.pandit_profile_id
         LEFT JOIN jyotishi_profiles jp ON jp.id=b.jyotishi_profile_id
         WHERE s.booking_id=$1 AND b.status='in_progress'
         FOR UPDATE OF s,b`,[bookingId]);
      const session=result.rows[0];
      if(!session)throw new NotFoundException("Active consultation session not found.");
      if(session.status!=="active")throw new ConflictException("Consultation session has ended.");
      if(actor.kind==="customer"&&session.customer_id!==actor.userId)throw new ForbiddenException("This consultation does not belong to your account.");
      const provider=resolveBookingProvider({
        booking_id:session.booking_id,provider_type:session.provider_type,
        pandit_profile_id:session.pandit_profile_id,pandit_user_id:session.pandit_user_id,
        pandit_status:session.pandit_status,jyotishi_profile_id:session.jyotishi_profile_id,
        jyotishi_user_id:session.jyotishi_user_id,jyotishi_status:session.jyotishi_status,
      });
      if(!provider)throw new ConflictException("A consultation session requires an explicitly assigned professional.");
      if(provider.providerType!=="pandit")throw new ConflictException("Jyotishi video/audio sessions are not enabled until provider-aware session billing and transport are implemented.");
      if(provider.status!=="active")throw new ForbiddenException("The assigned Pandit is not active.");
      if(actor.kind==="pandit"&&provider.userId!==actor.userId)throw new ForbiddenException("This consultation is not assigned to your Pandit account.");
      if(session.consultation_mode==="chat")throw new ConflictException("This booking is text-chat only and has no video/audio room.");
      const roleKey=`KPFJ_100MS_${actor.kind.toUpperCase()}_${session.consultation_mode.toUpperCase()}_ROLE`;
      const role=process.env[roleKey];
      if(!role)throw new ServiceUnavailableException("100ms participant roles are not configured.");
      let roomId=session.provider_room_id;
      let roomName=session.provider_room_name;
      if(!roomId){
        const room=await this.createRoom(accessKey,secret,templateId,session.id);
        roomId=room.id;roomName=room.name;
        await client.query(
          "UPDATE consultation_coin_sessions SET provider='100ms',provider_room_id=$2,provider_room_name=$3,provider_room_created_at=now() WHERE id=$1",
          [session.id,roomId,roomName]);
      }
      const now=Math.floor(Date.now()/1000);
      const tokenTtlSeconds=15*60;
      const expiresAtSeconds=now+tokenTtlSeconds;
      const token=signJwt({access_key:accessKey,room_id:roomId,user_id:actor.userId,role,type:"app",version:2,jti:randomUUID(),iat:now,nbf:now,exp:expiresAtSeconds},secret);
      await client.query("COMMIT");
      return {provider:"100ms",sessionId:session.id,roomId,roomName,mode:session.consultation_mode,userId:actor.userId,authToken:token,expiresAt:new Date(expiresAtSeconds*1000).toISOString()};
    }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
  }
}
