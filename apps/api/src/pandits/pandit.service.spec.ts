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
    ]),
    BadRequestException,
  );
});

test("rejects invalid weekdays and malformed time ranges", async () => {
  const service = makeService();
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [{ weekday: 7, startTime: "09:00", endTime: "10:00" }]),
    BadRequestException,
  );
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [{ weekday: 2, startTime: "9:00", endTime: "10:00" }]),
    BadRequestException,
  );
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [{ weekday: 2, startTime: "12:00", endTime: "10:00" }]),
    BadRequestException,
  );
});

test("allows adjacent time slots through input validation", async () => {
  const service = makeService();
  await assert.rejects(
    service.replaceMyAvailability("pandit-user", [
      { weekday: 3, startTime: "09:00", endTime: "10:00" },
      { weekday: 3, startTime: "10:00", endTime: "11:00" },
    ]),
    (error: unknown) => error instanceof Error && error.message.includes("Database must not be reached"),
  );
});

test("rejects more than 42 weekly availability slots", async () => {
  const service = makeService();
  const slots = Array.from({ length: 43 }, () => ({ weekday: 0, startTime: "09:00", endTime: "10:00" }));
  await assert.rejects(service.replaceMyAvailability("pandit-user", slots), BadRequestException);
});
