import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseService } from "../database/database.service";
import { ConsultationBookingService } from "./consultation-booking.service";

const serviceId="11111111-1111-4111-8111-111111111111";
const panditId="22222222-2222-4222-8222-222222222222";
const customerId="33333333-3333-4333-8333-333333333333";
const rateId="44444444-4444-4444-8444-444444444444";
const bookingId="55555555-5555-4555-8555-555555555555";
function fixture(rate:{pricing_method:"per_minute"|"fixed_duration";price_paise:string;fixed_duration_minutes:number|null;max_slot_duration_minutes?:number|null}|null={
  pricing_method:"per_minute",price_paise:"1250",fixed_duration_minutes:null,max_slot_duration_minutes:null
},overlappingBooking=false) {
  const statements:{sql:string;values:unknown[]}[]=[];
  const client={
    async query(sql:string,values:unknown[]=[]){
      statements.push({sql,values});
      if(sql.includes("SELECT s.id,s.name"))return {rows:[{id:serviceId,name:"Jyotish Consultation"}],rowCount:1};
      if(sql.includes("SELECT DISTINCT timezone FROM pandit_availability_rules"))return {rows:[{timezone:"Asia/Kolkata"}],rowCount:1};
      if(sql.includes("SELECT 1 FROM pandit_availability_rules"))return {rows:[{}],rowCount:1};
      if(sql.includes("FROM bookings") && sql.includes("provider_type='pandit'"))return {rows:overlappingBooking?[{id:bookingId}]:[],rowCount:overlappingBooking?1:0};
      if(sql.includes("FROM consultation_inr_rates")){
        return {rows:rate?[{id:rateId,...rate,consultation_mode:"video"}]:[],rowCount:rate?1:0};
      }
      if(sql.includes("FROM bookings b") && sql.includes("FOR UPDATE OF b"))return {rows:[{
        id:bookingId,booking_number:"KPFJ-20261207-ABCDEF1234",status:"requested",customer_id:customerId,
        provider_type:"pandit",pandit_profile_id:panditId,jyotishi_profile_id:null,professional_user_id:"66666666-6666-4666-8666-666666666666"
      }],rowCount:1};
      if(sql.includes("INSERT INTO bookings"))return {rows:[{
        id:bookingId,booking_number:"KPFJ-20261207-ABCDEF1234",status:"requested",
        service_id:serviceId,provider_type:"pandit",pandit_profile_id:panditId,consultation_mode:"video",
        scheduled_at:null,created_at:new Date()
      }],rowCount:1};
      return {rows:[],rowCount:1};
    },
    release(){}
  };
  const db={
    getPool:()=>({connect:async()=>client}),
    query:async(sql:string,values:unknown[]=[])=>(client.query(sql,values))
  };
  return {service:new ConsultationBookingService(db as unknown as DatabaseService),statements};
}
test("creates an INR per-minute booking with an immutable INR price snapshot",async()=>{
  const {service,statements}=fixture();
  const result=await service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video"});
  assert.equal(result.status,"requested");
  assert.equal(result.providerType,"pandit");
  assert.equal(result.currency,"INR");
  assert.equal(result.rateSnapshot.pricePaise,1250);
  assert.equal(result.rateSnapshot.priceRupees,12.5);
  assert.equal(result.rateSnapshot.pricingMethod,"per_minute");
  const insert=statements.find(x=>x.sql.includes("INSERT INTO bookings"));
  assert.ok(insert);
  assert.ok(insert.sql.includes("provider_type"));
  assert.match(insert.sql, /\x27pandit\x27/);
  assert.ok(insert.sql.includes("inr_rate_id"));
  assert.ok(insert.sql.includes("inr_rate_snapshot"));
  assert.equal(insert.values[8],rateId);
  assert.equal(insert.values[9],JSON.stringify(result.rateSnapshot));
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("scheduled per-minute booking fails closed until Admin configures maximum slot duration",async()=>{
  const {service,statements}=fixture();
  await assert.rejects(
    ()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video",scheduledAt:"2030-01-01T10:00:00.000Z"}),
    /Admin configures its maximum slot duration/,
  );
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO bookings")));
});

test("scheduled INR booking snapshots configured duration and provider timezone",async()=>{
  const {service,statements}=fixture({
    pricing_method:"per_minute",price_paise:"1250",fixed_duration_minutes:null,max_slot_duration_minutes:60
  });
  const result=await service.create(customerId,{
    serviceId,panditProfileId:panditId,consultationMode:"video",scheduledAt:"2030-01-01T10:00:00.000Z"
  });
  assert.equal(result.rateSnapshot.slotDurationMinutes,60);
  assert.equal(result.rateSnapshot.providerTimezone,"Asia/Kolkata");
  const insert=statements.find(x=>x.sql.includes("INSERT INTO bookings"));
  assert.ok(insert?.sql.includes("slot_duration_minutes,provider_timezone"));
  assert.equal(insert?.values[10],60);
  assert.equal(insert?.values[11],"Asia/Kolkata");
});

test("serializes scheduled booking on the Pandit row and rejects an overlapping reserved slot",async()=>{
  const {service,statements}=fixture({
    pricing_method:"per_minute",price_paise:"1250",fixed_duration_minutes:null,max_slot_duration_minutes:60
  },true);
  await assert.rejects(
    ()=>service.create(customerId,{
      serviceId,panditProfileId:panditId,consultationMode:"video",scheduledAt:"2030-01-01T10:00:00.000Z"
    }),
    /overlaps another reserved provider slot/,
  );
  const providerLock=statements.find(x=>x.sql.includes("SELECT s.id,s.name"));
  assert.ok(providerLock?.sql.includes("FOR UPDATE OF p"));
  const overlap=statements.find(x=>x.sql.includes("provider_type='pandit'"));
  assert.ok(overlap);
  assert.match(overlap.sql,/status IN \('requested','accepted','scheduled','in_progress'\)/);
  assert.deepEqual(overlap.values,[panditId,"2030-01-01T10:00:00.000Z",60]);
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO bookings")));
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
});

test("fixed-duration INR booking remains unavailable until upfront debit and refund policies are approved",async()=>{
  const {service,statements}=fixture({pricing_method:"fixed_duration",price_paise:"49900",fixed_duration_minutes:30});
  await assert.rejects(()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video"}),/Fixed-duration consultation bookings are not available yet/);
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO bookings")));
});
test("rejects booking when no active INR rate exists",async()=>{
  const {service,statements}=fixture(null);
  await assert.rejects(()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video"}),/अभी उपलब्ध नहीं है/);
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO bookings")));
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
});
test("validates service, Pandit and consultation mode before database access",async()=>{
  const {service,statements}=fixture();
  await assert.rejects(()=>service.create(customerId,{serviceId:"bad",panditProfileId:panditId,consultationMode:"video"}),/valid service/);
  await assert.rejects(()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"phone"}),/video, audio or chat/);
  assert.equal(statements.length,0);
});
test("rejects an invalid customer timezone before database access",async()=>{
  const {service,statements}=fixture();
  await assert.rejects(
    ()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video",timezone:"Not/A_Real_Zone"}),
    /valid IANA customer timezone/,
  );
  assert.equal(statements.length,0);
});

test("rejects date-only, offset-less and invalid calendar booking timestamps before database access",async()=>{
  const {service,statements}=fixture();
  for(const scheduledAt of ["2030-01-01","2030-01-01T10:00:00","2030-02-30T10:00:00Z"]){
    await assert.rejects(
      ()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video",scheduledAt}),
      /valid ISO-8601 timestamp/,
    );
  }
  assert.equal(statements.length,0);
});

test("rejects malformed reschedule timestamps before database access",async()=>{
  const {service,statements}=fixture();
  for(const scheduledAt of ["2030-01-01","2030-01-01T10:00:00","2030-02-30T10:00:00Z"]){
    await assert.rejects(
      ()=>service.requestReschedule(customerId,bookingId,{scheduledAt}),
      /valid ISO-8601 timestamp/,
    );
  }
  assert.equal(statements.length,0);
});

test("rejects malformed stored INR rate values before booking insert",async()=>{
  const {service,statements}=fixture({pricing_method:"fixed_duration",price_paise:"0",fixed_duration_minutes:0});
  await assert.rejects(()=>service.create(customerId,{serviceId,panditProfileId:panditId,consultationMode:"video"}),/price is invalid/);
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO bookings")));
});

test("customer can cancel only their own pending Pandit booking and the assigned Pandit is notified atomically",async()=>{
  const {service,statements}=fixture();
  const result=await service.cancelRequested(customerId,bookingId);
  assert.equal(result.status,"cancelled");
  assert.ok(statements.some(x=>x.sql.includes("WHERE b.id=$1 AND b.customer_id=$2")));
  assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status='cancelled'")));
  const notice=statements.find(x=>x.sql.includes("INSERT INTO consultation_booking_notifications"));
  assert.ok(notice);
  assert.deepEqual(notice.values.slice(0,2),[bookingId,"66666666-6666-4666-8666-666666666666"]);
  assert.ok(notice.sql.includes("'booking_cancelled'"));
  assert.ok(statements.some(x=>x.sql.includes("consultation.booking_cancelled_by_customer")));
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("invalid booking ID is rejected before database access for cancellation",async()=>{
  const {service,statements}=fixture();
  await assert.rejects(()=>service.cancelRequested(customerId,"not-a-uuid"),/Invalid booking ID/);
  assert.equal(statements.length,0);
});
