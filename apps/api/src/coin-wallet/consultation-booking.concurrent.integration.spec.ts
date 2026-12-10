import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { Pool, PoolClient } from "pg";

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
