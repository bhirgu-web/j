import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { Pool, PoolClient } from "pg";
import { DatabaseService } from "../database/database.service";
import { ConsultationBookingService } from "./consultation-booking.service";

/**
 * Real PostgreSQL concurrency regression for the same provider-row lock and
 * overlap predicate used by ConsultationBookingService.create().
 * Runs against the disposable, fully migrated CI database only.
 */
const databaseUrl=process.env.DATABASE_URL;
const integration=Boolean(databaseUrl);
const pool=integration?new Pool({connectionString:databaseUrl,max:8,ssl:process.env.DATABASE_SSL==="false"?false:undefined}):null;
after(async()=>{await pool?.end();});

function gate(){
  let release!:()=>void;
  const promise=new Promise<void>(resolve=>{release=resolve;});
  return {promise,release};
}

async function reserveSlot(client:PoolClient,profileId:string,customerId:string,serviceId:string,scheduledAt:Date,bookingNumber:string,hold?:{entered:ReturnType<typeof gate>;continue:ReturnType<typeof gate>}){
  await client.query("BEGIN");
  try{
    await client.query("SELECT id FROM pandit_profiles WHERE id=$1 FOR UPDATE",[profileId]);
    if(hold){hold.entered.release();await hold.continue.promise;}
    const overlap=await client.query(
      `SELECT id FROM bookings
       WHERE provider_type='pandit' AND pandit_profile_id=$1
         AND scheduled_at IS NOT NULL
         AND status IN ('requested','accepted','scheduled','in_progress')
         AND (slot_duration_minutes IS NULL OR
           (scheduled_at < $2::timestamptz + ($3::int * interval '1 minute')
            AND scheduled_at + (slot_duration_minutes * interval '1 minute') > $2::timestamptz))
       LIMIT 1`,
      [profileId,scheduledAt.toISOString(),60],
    );
    if(overlap.rowCount)throw new Error("overlaps another reserved provider slot");
    await client.query(
      `INSERT INTO bookings(booking_number,customer_id,provider_type,pandit_profile_id,service_id,status,
        delivery_mode,scheduled_at,amount_paise,currency,consultation_mode,slot_duration_minutes,provider_timezone)
       VALUES($1,$2,'pandit',$3,$4,'requested','online',$5,10000,'INR','video',60,'Asia/Kolkata')`,
      [bookingNumber,customerId,profileId,serviceId,scheduledAt],
    );
    await client.query("COMMIT");
    return "reserved";
  }catch(error){await client.query("ROLLBACK");throw error;}
}

test("PostgreSQL permits only one of two concurrent overlapping scheduled booking reservations",{skip:!integration},async()=>{
  assert.ok(pool);
  const suffix=randomUUID(),customerA=randomUUID(),customerB=randomUUID(),panditUser=randomUUID();
  const profileId=randomUUID(),categoryId=randomUUID(),serviceId=randomUUID();
  const bookingNumbers=[`IT-CREATE-A-${suffix}`,`IT-CREATE-B-${suffix}`];
  const scheduledAt=new Date(Date.now()+14*86400000);
  const firstEntered=gate(),allowFirstCommit=gate();
  const c1=await pool.connect(),c2=await pool.connect();
  try{
    await pool.query(
      "INSERT INTO users(id,email,display_name,status) VALUES($1,$2,'Concurrent Slot A','active'),($3,$4,'Concurrent Slot B','active'),($5,$6,'Concurrent Slot Pandit','active')",
      [customerA,`slot-a-${suffix}@integration.invalid`,customerB,`slot-b-${suffix}@integration.invalid`,panditUser,`slot-p-${suffix}@integration.invalid`],
    );
    await pool.query("INSERT INTO pandit_profiles(id,user_id,public_name,verification_status) VALUES($1,$2,'Concurrent Slot Pandit','active')",[profileId,panditUser]);
    await pool.query("INSERT INTO service_categories(id,name,slug) VALUES($1,'Concurrent Slot Test',$2)",[categoryId,`concurrent-slot-${suffix}`]);
    await pool.query(
      "INSERT INTO services(id,category_id,slug,name,description,delivery_mode,base_price_paise,duration_minutes,is_published) VALUES($1,$2,$3,'Concurrent Slot Test','Integration-only','online',10000,60,true)",
      [serviceId,categoryId,`concurrent-slot-service-${suffix}`],
    );

    const first=reserveSlot(c1,profileId,customerA,serviceId,scheduledAt,bookingNumbers[0],{entered:firstEntered,continue:allowFirstCommit});
    await firstEntered.promise;
    const secondBackend=await c2.query<{pid:number}>("SELECT pg_backend_pid() AS pid");
    const second=reserveSlot(c2,profileId,customerB,serviceId,scheduledAt,bookingNumbers[1]);
    // Confirm PostgreSQL reports the second transaction waiting on a lock;
    // a fixed sleep alone could pass even if the second transaction never started.
    const deadline=Date.now()+5000;
    let isWaiting=false;
    while(Date.now()<deadline){
      const activity=await pool.query<{wait_event_type:string|null}>(
        "SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1",
        [secondBackend.rows[0].pid],
      );
      if(activity.rows[0]?.wait_event_type==="Lock"){isWaiting=true;break;}
      await new Promise<void>(resolve=>setTimeout(resolve,10));
    }
    assert.equal(isWaiting,true,"the second PostgreSQL backend must be observed waiting for the provider row lock");
    allowFirstCommit.release();
    const outcomes=await Promise.allSettled([first,second]);
    assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1,"only one overlapping reservation may commit");
    assert.equal(outcomes.filter(x=>x.status==="rejected").length,1,"the second overlapping reservation must be rejected");
    const stored=await pool.query("SELECT count(*)::int AS count FROM bookings WHERE booking_number=ANY($1::text[])",[bookingNumbers]);
    assert.equal(stored.rows[0].count,1);
  }finally{
    await Promise.allSettled([c1.query("ROLLBACK"),c2.query("ROLLBACK")]);
    c1.release();c2.release();
    await pool.query("DELETE FROM bookings WHERE booking_number=ANY($1::text[])",[bookingNumbers]);
    await pool.query("DELETE FROM pandit_availability_rules WHERE pandit_profile_id=$1",[profileId]);
    await pool.query("DELETE FROM pandit_services WHERE pandit_profile_id=$1",[profileId]);
    await pool.query("DELETE FROM pandit_profiles WHERE id=$1",[profileId]);
    await pool.query("DELETE FROM services WHERE id=$1",[serviceId]);
    await pool.query("DELETE FROM service_categories WHERE id=$1",[categoryId]);
    await pool.query("DELETE FROM users WHERE id=ANY($1::uuid[])",[[customerA,customerB,panditUser]]);
  }
});


test("ConsultationBookingService.create serializes two overlapping scheduled requests for the same Pandit",{skip:!integration},async()=>{
  assert.ok(pool);
  const suffix=randomUUID(),customerA=randomUUID(),customerB=randomUUID(),panditUser=randomUUID();
  const profileId=randomUUID(),categoryId=randomUUID(),serviceId=randomUUID();
  const scheduledAt=new Date(Date.now()+14*86400000);
  // Use a stable midday slot in the configured Asia/Kolkata timezone; a UTC evening
  // can cross the provider day boundary and make this a test of availability, not locking.
  scheduledAt.setUTCHours(8,0,0,0);
  const db=new DatabaseService();
  const bookingService=new ConsultationBookingService(db);
  try{
    await pool.query(
      "INSERT INTO users(id,email,display_name,status) VALUES($1,$2,'Service Race A','active'),($3,$4,'Service Race B','active'),($5,$6,'Service Race Pandit','active')",
      [customerA,`service-race-a-${suffix}@integration.invalid`,customerB,`service-race-b-${suffix}@integration.invalid`,panditUser,`service-race-p-${suffix}@integration.invalid`],
    );
    await pool.query(
      "INSERT INTO pandit_profiles(id,user_id,public_name,verification_status) VALUES($1,$2,'Service Race Pandit','active')",
      [profileId,panditUser],
    );
    await pool.query(
      "INSERT INTO service_categories(id,name,slug) VALUES($1,'Service Race Test',$2)",
      [categoryId,`service-race-${suffix}`],
    );
    await pool.query(
      "INSERT INTO services(id,category_id,slug,name,description,delivery_mode,base_price_paise,duration_minutes,is_published) VALUES($1,$2,$3,'Service Race Test','Integration-only','online',10000,60,true)",
      [serviceId,categoryId,`service-race-service-${suffix}`],
    );
    await pool.query("INSERT INTO pandit_services(pandit_profile_id,service_id,is_active) VALUES($1,$2,true)",[profileId,serviceId]);
    await pool.query(
      "INSERT INTO consultation_inr_rates(service_id,pandit_profile_id,consultation_mode,pricing_method,price_paise,fixed_duration_minutes,max_slot_duration_minutes,is_active) VALUES($1,$2,'video','per_minute',10000,NULL,60,true)",
      [serviceId,profileId],
    );
    await pool.query(
      "INSERT INTO pandit_availability_rules(pandit_profile_id,weekday,start_time,end_time,timezone,is_active) SELECT $1,day,'00:00'::time,'23:59'::time,'Asia/Kolkata',true FROM generate_series(0,6) AS day",
      [profileId],
    );

    const request=(customerId:string)=>bookingService.create(customerId,{
      serviceId,panditProfileId:profileId,consultationMode:"video",scheduledAt:scheduledAt.toISOString(),timezone:"Asia/Kolkata",
    });
    const outcomes=await Promise.allSettled([request(customerA),request(customerB)]);
    const fulfilled=outcomes.filter((x):x is PromiseFulfilledResult<Awaited<ReturnType<typeof request>>>=>x.status==="fulfilled");
    const rejected=outcomes.filter((x):x is PromiseRejectedResult=>x.status==="rejected");
    assert.equal(fulfilled.length,1,"exactly one actual service request must commit");
    assert.equal(rejected.length,1,"the competing actual service request must be rejected");
    assert.match(String(rejected[0].reason?.message??rejected[0].reason),/overlaps another reserved provider slot/);
    const stored=await pool.query(
      "SELECT count(*)::int AS count FROM bookings WHERE provider_type='pandit' AND pandit_profile_id=$1 AND scheduled_at=$2",
      [profileId,scheduledAt],
    );
    assert.equal(stored.rows[0].count,1,"database must contain exactly one reservation at the contested time");
  }finally{
    await db.onModuleDestroy();
    await pool.query("DELETE FROM consultation_booking_notifications WHERE booking_id IN (SELECT id FROM bookings WHERE pandit_profile_id=$1)",[profileId]);
    await pool.query("DELETE FROM bookings WHERE pandit_profile_id=$1",[profileId]);
    await pool.query("DELETE FROM pandit_availability_rules WHERE pandit_profile_id=$1",[profileId]);
    await pool.query("DELETE FROM pandit_services WHERE pandit_profile_id=$1",[profileId]);
    await pool.query("DELETE FROM consultation_inr_rates WHERE service_id=$1",[serviceId]);
    await pool.query("DELETE FROM pandit_profiles WHERE id=$1",[profileId]);
    await pool.query("DELETE FROM services WHERE id=$1",[serviceId]);
    await pool.query("DELETE FROM service_categories WHERE id=$1",[categoryId]);
    await pool.query("DELETE FROM users WHERE id=ANY($1::uuid[])",[[customerA,customerB,panditUser]]);
  }
});
