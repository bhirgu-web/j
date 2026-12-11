import { strict as assert } from "node:assert";
import { test } from "node:test";
import { BadRequestException } from "@nestjs/common";
import { PanditService } from "./pandit.service";

function makeService() {
  const db = { getPool: () => { throw new Error("Database must not be reached for invalid input"); } };
  return new PanditService(db as never);
}

test("rejects overlapping availability slots on the same weekday", async () => {
  const service = makeService();
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [
      { weekday: 1, startTime: "09:00", endTime: "12:00" },
      { weekday: 1, startTime: "11:30", endTime: "13:00" },
    ], "Asia/Kolkata"),
    BadRequestException,
  );
});

test("rejects invalid weekdays and malformed time ranges", async () => {
  const service = makeService();
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [{ weekday: 7, startTime: "09:00", endTime: "10:00" }], "Asia/Kolkata"),
    BadRequestException,
  );
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [{ weekday: 2, startTime: "9:00", endTime: "10:00" }], "Asia/Kolkata"),
    BadRequestException,
  );
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [{ weekday: 2, startTime: "12:00", endTime: "10:00" }], "Asia/Kolkata"),
    BadRequestException,
  );
});

test("allows adjacent time slots through input validation", async () => {
  const service = makeService();
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [
      { weekday: 3, startTime: "09:00", endTime: "10:00" },
      { weekday: 3, startTime: "10:00", endTime: "11:00" },
    ], "Asia/Kolkata"),
    (error: unknown) => error instanceof Error && error.message.includes("Database must not be reached"),
  );
});

test("rejects more than 42 weekly availability slots", async () => {
  const service = makeService();
  const slots = Array.from({ length: 43 }, () => ({ weekday: 0, startTime: "09:00", endTime: "10:00" }));
  await assert.rejects(service.replaceMyAvailability("pandit-user", slots, "Asia/Kolkata"), BadRequestException);
});


function makeTransactionalService(profileId: string | null, document?: { id: string; document_type: string; review_status: string; scan_status: string; upload_status: string }, approvedDocumentTypes: string[] = [], currentStatus = "under_review") {
  const statements: Array<{ sql: string; params?: unknown[] }> = [];
  const client = {
    query: async (sql: string, params?: unknown[]) => {
      statements.push({ sql, params });
      if (sql.includes("SELECT id,verification_status FROM pandit_profiles WHERE user_id=$1 FOR UPDATE")) {
        return { rowCount: profileId ? 1 : 0, rows: profileId ? [{ id: profileId, verification_status: currentStatus }] : [] };
      }
      if (sql.includes("SELECT user_id FROM pandit_profiles WHERE id=$1")) {
        return { rowCount: profileId ? 1 : 0, rows: profileId ? [{ user_id: "pandit-user" }] : [] };
      }
      if (sql.includes("SELECT id,verification_status,user_id FROM pandit_profiles")) {
        return { rowCount: profileId ? 1 : 0, rows: profileId ? [{ id: profileId, verification_status: currentStatus, user_id: "pandit-user" }] : [] };
      }
      if (sql.includes("SELECT document_type FROM pandit_verification_documents")) {
        return { rowCount: approvedDocumentTypes.length, rows: approvedDocumentTypes.map((document_type) => ({ document_type })) };
      }
      if (sql.includes("SELECT id,document_type,review_status,scan_status,upload_status")) {
        return { rowCount: document ? 1 : 0, rows: document ? [document] : [] };
      }
      return { rowCount: 1, rows: [] };
    },
    release: () => undefined,
  };
  const db = { getPool: () => ({ connect: async () => client }) };
  return { service: new PanditService(db as never), statements };
}

test("availability replacement is scoped to the authenticated Pandit profile and records an audit event", async () => {
  const { service, statements } = makeTransactionalService("profile-123", undefined, [], "active");
  const result = await service.replaceMyAvailability("user-456", [
    { weekday: 1, startTime: "09:00", endTime: "10:00" },
  ], "Asia/Kolkata");
  assert.deepEqual(result, { success: true, slotCount: 1, timezone: "Asia/Kolkata" });
  const ownerLock = statements.find((entry) => entry.sql.includes("SELECT id,verification_status FROM pandit_profiles WHERE user_id=$1 FOR UPDATE"));
  assert.deepEqual(ownerLock?.params, ["user-456"]);
  assert.ok(statements.some((entry) => entry.sql.includes("DELETE FROM pandit_availability_rules WHERE pandit_profile_id=$1") && entry.params?.[0] === "profile-123"));
  assert.ok(statements.some((entry) => entry.sql.includes("INSERT INTO pandit_availability_rules") && entry.params?.[0] === "profile-123"));
  assert.ok(statements.some((entry) => entry.sql.includes("pandit.availability_updated")));
  assert.ok(statements.some((entry) => entry.sql === "COMMIT"));
});

test("availability cannot be changed by a user without their own Pandit profile", async () => {
  const { service, statements } = makeTransactionalService(null);
  await assert.rejects(
    service.replaceMyAvailability("unrelated-user", [{ weekday: 1, startTime: "09:00", endTime: "10:00" }], "Asia/Kolkata"),
    (error: unknown) => error instanceof Error && error.message.includes("Submit your Pandit application"),
  );
  assert.ok(statements.some((entry) => entry.sql === "ROLLBACK"));
  assert.ok(!statements.some((entry) => entry.sql.includes("INSERT INTO pandit_availability_rules")));
});

test("resubmitting a rejected application invalidates previously approved documents", async () => {
  const statements: Array<{sql:string;params?:unknown[]}> = [];
  const client = {
    query: async (sql:string,params?:unknown[]) => {
      statements.push({sql,params});
      if(sql.includes("SELECT phone_e164,phone_verified_at FROM users")) return {rowCount:1,rows:[{phone_e164:"+919876543210",phone_verified_at:new Date()}]};
      if(sql.includes("SELECT id,verification_status FROM pandit_profiles")) return {rowCount:1,rows:[{id:"profile-rejected",verification_status:"rejected"}]};
      return {rowCount:1,rows:[]};
    },
    release:()=>undefined,
  };
  const db = {getPool:()=>({connect:async()=>client})};
  const service = new PanditService(db as never);
  await service.submitApplication("pandit-user",{
    publicName:"Pandit Ji",legalName:"Legal Name",phoneE164:"+919876543210",experienceYears:5,
    qualifications:["Acharya"],languages:["hi"],address:{},serviceAreas:[],
  });
  const invalidation=statements.find(x=>x.sql.includes("UPDATE pandit_verification_documents"));
  assert.deepEqual(invalidation?.params,["pandit-user","profile-rejected"]);
  assert.ok(invalidation?.sql.includes("review_status<>'rejected'"));
  assert.ok(statements.some(x=>x.sql.includes("pandit.documents_invalidated_on_resubmission")));
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});

test("document review rejects a document until malware scanning marks it clean", async () => {
  const { service, statements } = makeTransactionalService(null, {
    id: "document-1",
    document_type: "identity",
    review_status: "pending",
    scan_status: "infected",
    upload_status: "finalized",
  });
  await assert.rejects(
    service.reviewDocument("admin-1", "profile-1", "document-1", { status: "approved" }),
    (error: unknown) => error instanceof Error && error.message.includes("malware scan"),
  );
  assert.ok(statements.some((entry) => entry.sql === "ROLLBACK"));
  assert.ok(!statements.some((entry) => entry.sql.includes("UPDATE pandit_verification_documents")));
});

test("infected pending document can be rejected with a reason but never approved", async () => {
  const { service, statements } = makeTransactionalService(null, {
    id: "document-infected", document_type: "identity", review_status: "pending", scan_status: "infected",
    upload_status: "finalized",
  });
  await assert.rejects(
    service.reviewDocument("admin-1", "profile-1", "document-infected", { status: "approved" }),
    (error: unknown) => error instanceof Error && error.message.includes("cannot be approved"),
  );
  assert.ok(!statements.some((entry) => entry.sql.includes("UPDATE pandit_verification_documents")));
  const accepted = await service.reviewDocument("admin-1", "profile-1", "document-infected", { status: "rejected", reason: "Malware detected" });
  assert.deepEqual(accepted, { success: true, documentId: "document-infected", reviewStatus: "rejected" });
  assert.ok(statements.some((entry) => entry.sql.includes("INSERT INTO audit_logs") && entry.params?.[1] === "pandit.document_rejected"));
});

test("document review requires a reason when rejecting", async () => {
  const service = makeService();
  await assert.rejects(
    service.reviewDocument("admin-1", "profile-1", "document-1", { status: "rejected", reason: " " }),
    BadRequestException,
  );
});


test("clean pending document can be approved and audit logged", async () => {
  const { service, statements } = makeTransactionalService(null, {
    id: "document-clean", document_type: "identity", review_status: "pending", scan_status: "clean",
    upload_status: "finalized",
  });
  const result = await service.reviewDocument("admin-1", "profile-1", "document-clean", { status: "approved" });
  assert.deepEqual(result, { success: true, documentId: "document-clean", reviewStatus: "approved" });
  const update = statements.find((entry) => entry.sql.includes("UPDATE pandit_verification_documents"));
  assert.deepEqual(update?.params, ["approved", "admin-1", null, "document-clean"]);
  assert.ok(statements.some((entry) => entry.sql.includes("INSERT INTO audit_logs") && entry.params?.[1] === "pandit.document_approved"));
  assert.ok(statements.some((entry) => entry.sql === "COMMIT"));
});

test("Phase 1 verification requires an approved qualification document, not identity documents", async () => {
  const { service, statements } = makeTransactionalService("profile-1");
  await assert.rejects(
    service.transition("admin-1", "profile-1", { status: "verified" }),
    (error: unknown) => error instanceof Error && error.message.includes("At least one approved qualification document"),
  );
  assert.ok(statements.some((entry) => entry.sql === "ROLLBACK"));
  assert.ok(!statements.some((entry) => entry.sql.includes("UPDATE pandit_profiles")));
});

test("Admin cannot activate a verified Pandit without a clean approved qualification document", async () => {
  const { service, statements } = makeTransactionalService("profile-verified", undefined, [], "verified");
  await assert.rejects(
    service.transition("admin-1", "profile-verified", { status: "active" }),
    (error: unknown) => error instanceof Error && error.message.includes("At least one approved qualification document"),
  );
  assert.ok(statements.some((entry) => entry.sql === "ROLLBACK"));
  assert.ok(!statements.some((entry) => entry.sql.includes("UPDATE pandit_profiles")));
});

test("Phase 1 allows verification with a clean approved qualification document alone", async () => {
  const { service, statements } = makeTransactionalService("profile-1", undefined, ["qualification"]);
  const result = await service.transition("admin-1", "profile-1", { status: "verified" });
  assert.deepEqual(result, { success: true, profileId: "profile-1", verificationStatus: "verified" });
  assert.ok(statements.some((entry) => entry.sql.includes("UPDATE pandit_profiles")));
  assert.ok(statements.some((entry) => entry.sql === "COMMIT"));
});


test("Pandit status transition rejects an invalid jump and rolls back", async () => {
  const { service, statements } = makeTransactionalService("profile-1");
  await assert.rejects(
    service.transition("admin-1", "profile-1", { status: "active" }),
    (error: unknown) => error instanceof Error && error.message.includes("Transition from under_review to active is not allowed"),
  );
  assert.ok(statements.some((entry) => entry.sql === "ROLLBACK"));
  assert.ok(!statements.some((entry) => entry.sql.includes("UPDATE pandit_profiles")));
});

test("Pandit rejection transition requires a reason and does not change status", async () => {
  const { service, statements } = makeTransactionalService("profile-1");
  await assert.rejects(
    service.transition("admin-1", "profile-1", { status: "rejected", reason: " " }),
    (error: unknown) => error instanceof Error && error.message.includes("A rejection reason is required"),
  );
  assert.ok(statements.some((entry) => entry.sql === "ROLLBACK"));
  assert.ok(!statements.some((entry) => entry.sql.includes("UPDATE pandit_profiles")));
});

test("document review cannot access a document belonging to another or unknown profile", async () => {
  const { service, statements } = makeTransactionalService(null);
  await assert.rejects(
    service.reviewDocument("admin-1", "profile-other", "document-unknown", { status: "approved" }),
    (error: unknown) => error instanceof Error && error.message.includes("Verification document not found"),
  );
  const lookup = statements.find((entry) => entry.sql.includes("SELECT id,document_type,review_status,scan_status"));
  assert.deepEqual(lookup?.params, ["document-unknown", "profile-other"]);
  assert.ok(statements.some((entry) => entry.sql === "ROLLBACK"));
  assert.ok(!statements.some((entry) => entry.sql.includes("UPDATE pandit_verification_documents")));
});
test("application detail includes status and document review history scoped to the profile", async () => {
  const calls: Array<{ sql: string; params?: unknown[] }> = [];
  const db = {
    query: async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params });
      if (sql.includes("SELECT p.*,u.display_name")) return { rowCount: 1, rows: [{ id: "profile-history", public_name: "Pandit Ji" }] };
      if (sql.includes("FROM pandit_verification_events")) return { rowCount: 1, rows: [{ id: "event-1", event_type: "status", from_status: "applied", to_status: "under_review", reason: null }] };
      throw new Error("Unexpected query");
    },
  };
  const service = new PanditService(db as never);
  const result = await service.getApplication("profile-history");
  assert.equal((result as Record<string, unknown>).id, "profile-history");
  assert.equal(result.history.length, 1);
  assert.equal(result.history[0].event_type, "status");
  const historyQuery = calls.find((entry) => entry.sql.includes("FROM pandit_verification_events"));
  assert.deepEqual(historyQuery?.params, ["profile-history"]);
  assert.ok(historyQuery?.sql.includes("pandit_verification_document"));
  assert.ok(historyQuery?.sql.includes("LIMIT 100"));
});

test("external email requests reject sensitive identity and financial document categories before database access", async () => {
  const service = new PanditService({ query: async () => { throw new Error("Database must not be reached"); } } as never);
  await assert.rejects(
    service.createExternalDocumentRequest("admin-1", "profile-1", { documentLabel: "Aadhaar card copy" }),
    (error: unknown) => error instanceof Error && error.message.includes("must not be requested through ordinary email"),
  );
  await assert.rejects(
    service.createExternalDocumentRequest("admin-1", "profile-1", { documentLabel: "Bank account details" }),
    (error: unknown) => error instanceof Error && error.message.includes("must not be requested through ordinary email"),
  );
  await assert.rejects(
    service.createExternalDocumentRequest("admin-1", "profile-1", { documentLabel: "PAN card copy" }),
    (error: unknown) => error instanceof Error && error.message.includes("must not be requested through ordinary email"),
  );
  await assert.rejects(
    service.createExternalDocumentRequest("admin-1", "profile-1", { documentLabel: "Driving licence copy" }),
    (error: unknown) => error instanceof Error && error.message.includes("must not be requested through ordinary email"),
  );
});

test("external email request requires a useful non-sensitive label", async () => {
  const service = new PanditService({ query: async () => { throw new Error("Database must not be reached"); } } as never);
  await assert.rejects(
    service.createExternalDocumentRequest("admin-1", "profile-1", { documentLabel: " " }),
    BadRequestException,
  );
});


test("application cannot replace the OTP-verified mobile number", async () => {
  const statements: Array<{sql:string;params?:unknown[]}> = [];
  const client = {
    query: async (sql:string,params?:unknown[]) => {
      statements.push({sql,params});
      if(sql.includes("SELECT phone_e164,phone_verified_at FROM users")) return {rowCount:1,rows:[{phone_e164:"+919876543210",phone_verified_at:new Date()}]};
      return {rowCount:0,rows:[]};
    },
    release:()=>undefined,
  };
  const service = new PanditService({getPool:()=>({connect:async()=>client})} as never);
  await assert.rejects(
    service.submitApplication("pandit-user",{
      publicName:"Pandit Ji",legalName:"Legal Name",phoneE164:"+918765432109",experienceYears:2,
      qualifications:["Acharya"],languages:["hi"],address:{},serviceAreas:[],
    }),
    (error:unknown)=>error instanceof Error&&error.message.includes("must match the verified Pandit account number"),
  );
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO pandit_profiles")));
});


test("Pandit with an applied or under-review profile cannot publish availability before activation", async () => {
  const statements: Array<{sql:string;params?:unknown[]}> = [];
  const client = {
    query: async (sql:string,params?:unknown[]) => {
      statements.push({sql,params});
      if(sql.includes("SELECT id,verification_status FROM pandit_profiles WHERE user_id=$1 FOR UPDATE")) {
        return {rowCount:1,rows:[{id:"profile-pending",verification_status:"applied"}]};
      }
      return {rowCount:1,rows:[]};
    },
    release:()=>undefined,
  };
  const service = new PanditService({getPool:()=>({connect:async()=>client})} as never);
  await assert.rejects(
    service.replaceMyAvailability("pandit-user",[{weekday:1,startTime:"09:00",endTime:"10:00"}],"Asia/Kolkata"),
    (error:unknown)=>error instanceof Error&&error.message.includes("only after Admin activates"),
  );
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
  assert.ok(!statements.some(x=>x.sql.includes("INSERT INTO pandit_availability_rules")));
});


test("suspending an active Pandit immediately unpublishes all availability slots", async () => {
  const {service,statements}=makeTransactionalService("profile-active",undefined,[],"active");
  const result=await service.transition("admin-1","profile-active",{status:"suspended",reason:"Verification concern"});
  assert.deepEqual(result,{success:true,profileId:"profile-active",verificationStatus:"suspended"});
  const ownerLookup=statements.findIndex(x=>x.sql.includes("SELECT user_id FROM pandit_profiles WHERE id=$1"));
  const userLock=statements.findIndex(x=>x.sql.includes("SELECT id FROM users WHERE id=$1 FOR UPDATE"));
  const profileLock=statements.findIndex(x=>x.sql.includes("SELECT id,verification_status,user_id FROM pandit_profiles"));
  assert.ok(ownerLookup>=0&&userLock>ownerLookup&&profileLock>userLock);
  assert.ok(statements.some(x=>x.sql==="UPDATE pandit_availability_rules SET is_active=false WHERE pandit_profile_id=$1"&&x.params?.[0]==="profile-active"));
  assert.ok(statements.some(x=>x.sql==="DELETE FROM auth_sessions WHERE user_id=$1"&&x.params?.[0]==="pandit-user"));
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});


function makeBookingResponseService(options:{booking?:{id:string;status:string;booking_number:string;customer_id:string;pandit_profile_id:string;verification_status:string}|null}={}) {
  const statements:Array<{sql:string;params?:unknown[]}>=[];
  const client={
    query:async(sql:string,params?:unknown[])=>{
      statements.push({sql,params});
      if(sql.includes("SELECT b.id,b.status,b.booking_number")) return {rowCount:options.booking?1:0,rows:options.booking?[options.booking]:[]};
      return {rowCount:1,rows:[]};
    },
    release:()=>undefined,
  };
  const db={getPool:()=>({connect:async()=>client})};
  return {service:new PanditService(db as never),statements};
}
test("active Pandit can accept only their own requested consultation booking",async()=>{
  const booking={id:"booking-1",status:"requested",booking_number:"KPFJ-1",customer_id:"customer-1",pandit_profile_id:"profile-1",verification_status:"active"};
  const {service,statements}=makeBookingResponseService({booking});
  const result=await service.respondToConsultationBooking("pandit-user-1","11111111-1111-4111-8111-111111111111",{decision:"accept"});
  assert.equal(result.status,"accepted");
  assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")&&x.params?.[0]==="accepted"));
  assert.ok(statements.some(x=>x.sql.includes("INSERT INTO audit_logs")&&x.params?.[1]==="consultation.booking_accepted"));
  const notice=statements.find(x=>x.sql.includes("INSERT INTO consultation_booking_notifications"));
  assert.deepEqual(notice?.params?.slice(0,3),["11111111-1111-4111-8111-111111111111","customer-1","booking_accepted"]);
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("Pandit cannot respond to a booking outside their own profile",async()=>{
  const {service,statements}=makeBookingResponseService({booking:null});
  await assert.rejects(()=>service.respondToConsultationBooking("other-pandit","11111111-1111-4111-8111-111111111111",{decision:"accept"}));
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")));
});
test("declining a consultation booking requires a reason and records cancellation",async()=>{
  const booking={id:"booking-1",status:"requested",booking_number:"KPFJ-1",customer_id:"customer-1",pandit_profile_id:"profile-1",verification_status:"active"};
  const {service,statements}=makeBookingResponseService({booking});
  await assert.rejects(()=>service.respondToConsultationBooking("pandit-user-1","11111111-1111-4111-8111-111111111111",{decision:"decline"}));
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")));
  const result=await service.respondToConsultationBooking("pandit-user-1","11111111-1111-4111-8111-111111111111",{decision:"decline",reason:"Unavailable at requested time"});
  assert.equal(result.status,"cancelled");
  assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")&&x.params?.[0]==="cancelled"));
  assert.ok(statements.some(x=>x.sql.includes("INSERT INTO audit_logs")&&x.params?.[1]==="consultation.booking_declined"));
  const notice=statements.find(x=>x.sql.includes("INSERT INTO consultation_booking_notifications"));
  assert.deepEqual(notice?.params?.slice(0,3),["11111111-1111-4111-8111-111111111111","customer-1","booking_declined"]);
});
test("suspended Pandit cannot accept consultation requests",async()=>{
  const booking={id:"booking-1",status:"requested",booking_number:"KPFJ-1",customer_id:"customer-1",pandit_profile_id:"profile-1",verification_status:"suspended"};
  const {service,statements}=makeBookingResponseService({booking});
  await assert.rejects(()=>service.respondToConsultationBooking("pandit-user-1","11111111-1111-4111-8111-111111111111",{decision:"accept"}));
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")));
});


test("Admin consultation booking read is explicitly scoped to the requested Pandit profile and audited", async () => {
  const statements:Array<{sql:string;params?:unknown[]}>=[];
  const db={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT id FROM pandit_profiles"))return {rowCount:1,rows:[{id:"11111111-1111-4111-8111-111111111111"}]};if(sql.includes("SELECT b.id,b.booking_number"))return {rowCount:1,rows:[{id:"booking-1"}]};return {rowCount:1,rows:[]};}};
  const service=new PanditService(db as never);
  const result=await service.listAdminConsultationBookings("admin-1","11111111-1111-4111-8111-111111111111");
  assert.equal(result.items.length,1);
  const bookingQuery=statements.find(x=>x.sql.includes("SELECT b.id,b.booking_number"));
  assert.deepEqual(bookingQuery?.params,["11111111-1111-4111-8111-111111111111"]);
  assert.ok(bookingQuery?.sql.includes("WHERE b.pandit_profile_id=$1"));
  assert.ok(statements.some(x=>x.sql.includes("admin.pandit_consultation_bookings_viewed")&&x.params?.[0]==="admin-1"));
});

test("Admin availability read is scoped to the requested Pandit profile and audited", async () => {
  const statements:Array<{sql:string;params?:unknown[]}>=[];
  const db={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT id FROM pandit_profiles"))return {rowCount:1,rows:[{id:"11111111-1111-4111-8111-111111111111"}]};if(sql.includes("SELECT id,weekday"))return {rowCount:1,rows:[{id:"slot-1"}]};return {rowCount:1,rows:[]};}};
  const service=new PanditService(db as never);
  const result=await service.getAdminAvailability("admin-2","11111111-1111-4111-8111-111111111111");
  assert.equal(result.items.length,1);
  const availabilityQuery=statements.find(x=>x.sql.includes("SELECT id,weekday"));
  assert.deepEqual(availabilityQuery?.params,["11111111-1111-4111-8111-111111111111"]);
  assert.ok(statements.some(x=>x.sql.includes("admin.pandit_availability_viewed")&&x.params?.[0]==="admin-2"));
});

test("Admin Pandit operational reads reject malformed and unknown target profiles", async () => {
  const service=makeService();
  await assert.rejects(service.listAdminConsultationBookings("admin-1","not-a-uuid"),BadRequestException);
  await assert.rejects(service.getAdminAvailability("admin-1","not-a-uuid"),BadRequestException);
});

test("active Pandit can cancel own accepted booking before session start with customer notice and audit",async()=>{
 const statements:Array<{sql:string;params?:unknown[]}>=[],booking={id:"booking-1",status:"accepted",booking_number:"KPFJ-1",customer_id:"customer-1",pandit_profile_id:"profile-1",verification_status:"active"};
 const client={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT b.id,b.status,b.booking_number"))return {rowCount:1,rows:[booking]};if(sql.includes("SELECT id FROM consultation_coin_sessions"))return {rowCount:0,rows:[]};return {rowCount:1,rows:[]};},release:()=>undefined};
 const service=new PanditService({getPool:()=>({connect:async()=>client})} as never);
 const result=await service.cancelAcceptedConsultationBooking("pandit-user-1","11111111-1111-4111-8111-111111111111",{reason:"Unexpected emergency"});
 assert.equal(result.status,"cancelled");
 assert.ok(statements.some(x=>x.sql.includes("provider_type='pandit'")&&x.sql.includes("p.user_id=$2")));
 assert.ok(statements.some(x=>x.sql.includes("UPDATE bookings SET status='cancelled'")));
 const notice=statements.find(x=>x.sql.includes("INSERT INTO consultation_booking_notifications"));
 assert.deepEqual(notice?.params?.slice(0,2),["11111111-1111-4111-8111-111111111111","customer-1"]);
 assert.ok(notice?.sql.includes("'booking_cancelled_by_pandit'"));
 assert.ok(statements.some(x=>x.sql.includes("consultation.booking_cancelled_by_pandit")));
 assert.ok(statements.some(x=>x.sql==="COMMIT"));
});
test("Pandit cancellation requires a reason and rejects bookings with an existing session",async()=>{
 const statements:Array<{sql:string;params?:unknown[]}>=[],booking={id:"booking-1",status:"accepted",booking_number:"KPFJ-1",customer_id:"customer-1",pandit_profile_id:"profile-1",verification_status:"active"};
 const client={query:async(sql:string,params?:unknown[])=>{statements.push({sql,params});if(sql.includes("SELECT b.id,b.status,b.booking_number"))return {rowCount:1,rows:[booking]};if(sql.includes("SELECT id FROM consultation_coin_sessions"))return {rowCount:1,rows:[{id:"session-1"}]};return {rowCount:1,rows:[]};},release:()=>undefined};
 const service=new PanditService({getPool:()=>({connect:async()=>client})} as never);
 await assert.rejects(()=>service.cancelAcceptedConsultationBooking("pandit-user-1","11111111-1111-4111-8111-111111111111",{reason:" "}),/at least 5 characters/);
 await assert.rejects(()=>service.cancelAcceptedConsultationBooking("pandit-user-1","11111111-1111-4111-8111-111111111111",{reason:"Emergency happened"}),/formal interruption and refund workflow/);
 assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status='cancelled'")));
});


test("rejects invalid IANA timezone before changing availability", async () => {
  const service = makeService();
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [{ weekday: 1, startTime: "09:00", endTime: "10:00" }], "Mars/Olympus"),
    BadRequestException,
  );
});


function makeScheduledAcceptanceService(options:{
  scheduledAt?:Date;duration?:number|null;timezone?:string;conflict?:boolean;availability?:boolean;
}={}){
  const statements:Array<{sql:string;params?:unknown[]}>=[];
  const bookingId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const client={
    query:async(sql:string,params?:unknown[])=>{
      statements.push({sql,params});
      if(sql.includes("SELECT b.id,b.status,b.booking_number")){
        return {rowCount:1,rows:[{
          id:bookingId,status:"requested",booking_number:"KPFJ-SCHEDULED-1",customer_id:"customer-1",
          pandit_profile_id:"profile-1",verification_status:"active",
          scheduled_at:options.scheduledAt??new Date("2030-01-01T04:30:00.000Z"),
          slot_duration_minutes:options.duration===undefined?60:options.duration,
        }]};
      }
      if(sql.includes("SELECT DISTINCT timezone FROM pandit_availability_rules")){
        return {rowCount:1,rows:[{timezone:options.timezone??"Asia/Kolkata"}]};
      }
      if(sql.includes("SELECT 1 FROM pandit_availability_rules")){
        return {rowCount:options.availability===false?0:1,rows:options.availability===false?[]:[{}]};
      }
      if(sql.includes("SELECT id FROM bookings WHERE provider_type='pandit'")){
        return {rowCount:options.conflict?1:0,rows:options.conflict?[{id:"existing-booking"}]:[]};
      }
      return {rowCount:1,rows:[]};
    },
    release:()=>undefined,
  };
  const service=new PanditService({getPool:()=>({connect:async()=>client})} as never);
  return {service,statements,bookingId};
}

test("scheduled acceptance permits adjacent half-open intervals and rechecks duration under provider lock",async()=>{
  const {service,statements,bookingId}=makeScheduledAcceptanceService({conflict:false});
  const result=await service.respondToConsultationBooking("pandit-user-1",bookingId,{decision:"accept"});
  assert.equal(result.status,"accepted");
  const ownerLock=statements.find(x=>x.sql.includes("FOR UPDATE OF b,p"));
  assert.ok(ownerLock,"booking and provider profile must be locked before the capacity check");
  const capacity=statements.find(x=>x.sql.includes("SELECT id FROM bookings WHERE provider_type='pandit'"));
  assert.ok(capacity);
  assert.ok(statements.indexOf(ownerLock)<statements.indexOf(capacity), "provider row lock must be acquired before the capacity read");
  assert.match(capacity!.sql,/scheduled_at < \$3::timestamptz \+ \(\$4::int \* interval '1 minute'\)/);
  assert.match(capacity!.sql,/scheduled_at \+ \(slot_duration_minutes \* interval '1 minute'\) > \$3::timestamptz/);
  assert.deepEqual(capacity!.params,["profile-1",bookingId,new Date("2030-01-01T04:30:00.000Z"),60]);
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});

test("scheduled acceptance rejects an expired consultation time before capacity checks",async()=>{
  const {service,statements,bookingId}=makeScheduledAcceptanceService({scheduledAt:new Date("2020-01-01T04:30:00.000Z")});
  await assert.rejects(
    service.respondToConsultationBooking("pandit-user-1",bookingId,{decision:"accept"}),
    /scheduled consultation time has passed/,
  );
  assert.ok(!statements.some(x=>x.sql.includes("SELECT id FROM bookings WHERE provider_type='pandit'")));
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")));
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
});

test("scheduled acceptance rejects a partial overlap with an already reserved booking",async()=>{
  const {service,statements,bookingId}=makeScheduledAcceptanceService({conflict:true});
  await assert.rejects(
    service.respondToConsultationBooking("pandit-user-1",bookingId,{decision:"accept"}),
    /overlaps another reserved provider slot/,
  );
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")));
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
});

test("legacy active booking with unknown duration blocks scheduled acceptance conservatively",async()=>{
  const {service,statements,bookingId}=makeScheduledAcceptanceService({conflict:true});
  await assert.rejects(
    service.respondToConsultationBooking("pandit-user-1",bookingId,{decision:"accept"}),
    /older booking with unknown duration/,
  );
  const capacity=statements.find(x=>x.sql.includes("SELECT id FROM bookings WHERE provider_type='pandit'"));
  assert.ok(capacity?.sql.includes("slot_duration_minutes IS NULL"));
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")));
});

test("scheduled acceptance validates complete duration in the provider timezone across DST boundaries",async()=>{
  const scheduledAt=new Date("2030-03-10T06:30:00.000Z");
  const {service,statements,bookingId}=makeScheduledAcceptanceService({
    scheduledAt,duration:60,timezone:"America/New_York",availability:true,
  });
  const result=await service.respondToConsultationBooking("pandit-user-1",bookingId,{decision:"accept"});
  assert.equal(result.status,"accepted");
  const availability=statements.find(x=>x.sql.includes("SELECT 1 FROM pandit_availability_rules"));
  assert.ok(availability?.sql.includes("AT TIME ZONE $4"));
  assert.deepEqual(availability?.params,["profile-1",scheduledAt,60,"America/New_York"]);
  const update=statements.find(x=>x.sql.includes("UPDATE bookings SET status=$1"));
  assert.equal(update?.params?.[1],"America/New_York");
});

test("scheduled acceptance fails closed when the complete duration no longer fits availability",async()=>{
  const {service,statements,bookingId}=makeScheduledAcceptanceService({availability:false});
  await assert.rejects(
    service.respondToConsultationBooking("pandit-user-1",bookingId,{decision:"accept"}),
    /complete consultation duration does not fit/,
  );
  assert.ok(!statements.some(x=>x.sql.includes("SELECT id FROM bookings WHERE provider_type='pandit'")));
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET status=$1")));
});


function makeRescheduleApprovalService(options:{
  conflict?:boolean;availability?:boolean;duration?:number|null;timezone?:string;status?:string;
}={}){
  const statements:Array<{sql:string;params?:unknown[]}>=[];
  const requestId="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const bookingId="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const proposedAt=new Date("2030-03-10T06:30:00.000Z");
  const client={
    query:async(sql:string,params?:unknown[])=>{
      statements.push({sql,params});
      if(sql.includes("SELECT id FROM consultation_coin_sessions")){
        return {rowCount:0,rows:[]};
      }
      if(sql.includes("SELECT r.id,r.booking_id,r.status")){
        return {rowCount:1,rows:[{
          id:requestId,booking_id:bookingId,status:options.status??"pending",proposed_scheduled_at:proposedAt,
          booking_number:"KPFJ-RESCHEDULE-1",customer_id:"customer-1",pandit_profile_id:"profile-1",
          verification_status:"active",slot_duration_minutes:options.duration===undefined?60:options.duration,
        }]};
      }
      if(sql.includes("SELECT DISTINCT timezone FROM pandit_availability_rules")){
        return {rowCount:1,rows:[{timezone:options.timezone??"America/New_York"}]};
      }
      if(sql.includes("SELECT 1 FROM pandit_availability_rules")){
        return {rowCount:options.availability===false?0:1,rows:options.availability===false?[]:[{}]};
      }
      if(sql.includes("SELECT id FROM bookings WHERE provider_type='pandit'")){
        return {rowCount:options.conflict?1:0,rows:options.conflict?[{id:"other-booking"}]:[]};
      }
      if(sql.includes("UPDATE bookings SET scheduled_at")){
        return {rowCount:1,rows:[]};
      }
      return {rowCount:1,rows:[]};
    },
    release:()=>undefined,
  };
  const service=new PanditService({getPool:()=>({connect:async()=>client})} as never);
  return {service,statements,requestId,bookingId,proposedAt};
}

test("reschedule approval checks the complete elapsed slot in provider timezone and commits atomically",async()=>{
  const {service,statements,requestId,bookingId,proposedAt}=makeRescheduleApprovalService();
  const result=await service.respondToRescheduleRequest("pandit-user-1",requestId,{decision:"accept"});
  assert.equal(result.status,"accepted");
  const profileLock=statements.findIndex(x=>x.sql==="SELECT id FROM pandit_profiles WHERE id=$1 FOR UPDATE");
  const availability=statements.find(x=>x.sql.includes("SELECT 1 FROM pandit_availability_rules"));
  assert.ok(profileLock>=0);
  assert.ok(availability);
  assert.match(availability!.sql,/\$2::timestamptz \+ \(\$3::int \* interval '1 minute'\)/);
  assert.match(availability!.sql,/AT TIME ZONE \$4/);
  assert.deepEqual(availability!.params,["profile-1",proposedAt,60,"America/New_York"]);
  const conflict=statements.find(x=>x.sql.includes("SELECT id FROM bookings WHERE provider_type='pandit'"));
  assert.ok(conflict);
  assert.ok(profileLock<statements.indexOf(conflict), "provider row lock must be acquired before the overlap read");
  assert.match(conflict!.sql,/scheduled_at < \$2::timestamptz \+ \(\$4::int \* interval '1 minute'\)/);
  assert.match(conflict!.sql,/scheduled_at \+ \(slot_duration_minutes \* interval '1 minute'\) > \$2::timestamptz/);
  const move=statements.find(x=>x.sql.includes("UPDATE bookings SET scheduled_at"));
  assert.deepEqual(move?.params,[proposedAt,"America/New_York",bookingId]);
  assert.ok(statements.some(x=>x.sql.includes("UPDATE consultation_reschedule_requests SET status=$1")));
  assert.ok(statements.some(x=>x.sql==="COMMIT"));
});

test("reschedule approval rejects a partial interval overlap without moving booking",async()=>{
  const {service,statements,requestId}=makeRescheduleApprovalService({conflict:true});
  await assert.rejects(
    service.respondToRescheduleRequest("pandit-user-1",requestId,{decision:"accept"}),
    /overlaps another reserved provider slot/,
  );
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE bookings SET scheduled_at")));
  assert.ok(!statements.some(x=>x.sql.includes("UPDATE consultation_reschedule_requests SET status=$1")));
  assert.ok(statements.some(x=>x.sql==="ROLLBACK"));
});

test("reschedule approval fails closed for unknown legacy duration or unavailable full slot",async()=>{
  const legacy=makeRescheduleApprovalService({duration:null});
  await assert.rejects(
    legacy.service.respondToRescheduleRequest("pandit-user-1",legacy.requestId,{decision:"accept"}),
    /no valid duration snapshot/,
  );
  assert.ok(!legacy.statements.some(x=>x.sql.includes("UPDATE bookings SET scheduled_at")));
  const unavailable=makeRescheduleApprovalService({availability:false});
  await assert.rejects(
    unavailable.service.respondToRescheduleRequest("pandit-user-1",unavailable.requestId,{decision:"accept"}),
    /complete consultation duration does not fit/,
  );
  assert.ok(!unavailable.statements.some(x=>x.sql.includes("UPDATE bookings SET scheduled_at")));
});
