import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";

export interface CustomerKundliPreviewDto {
  birthPlaceId: string;
  localDate: string;
  localTime: string;
  jatakName?: string;
}

/**
 * Runtime boundary for the customer preview endpoint. A plain TypeScript
 * interface is erased at runtime, so this pipe explicitly validates shape,
 * calendar values and the strict allow-list before the controller runs.
 */
@Injectable()
export class CustomerKundliPreviewValidationPipe implements PipeTransform {
  transform(value: unknown): CustomerKundliPreviewDto {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new BadRequestException("A JSON object with birthPlaceId, localDate and localTime is required.");
    }
    const body = value as Record<string, unknown>;
    const allowed = new Set(["birthPlaceId", "localDate", "localTime", "jatakName"]);
    const unexpected = Object.keys(body).filter((key) => !allowed.has(key));
    if (unexpected.length) {
      throw new BadRequestException(`Unexpected Kundli preview field(s): ${unexpected.join(", ")}.`);
    }
    if (typeof body.birthPlaceId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.birthPlaceId)) {
      throw new BadRequestException("birthPlaceId must be a valid selected location UUID.");
    }
    if (typeof body.localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.localDate)) {
      throw new BadRequestException("localDate must use YYYY-MM-DD format.");
    }
    const [year, month, day] = body.localDate.split("-").map(Number);
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    if (year < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
      throw new BadRequestException("localDate must be a valid calendar date.");
    }
    if (typeof body.localTime !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(body.localTime)) {
      throw new BadRequestException("localTime must use HH:mm or HH:mm:ss format.");
    }
    let jatakName: string | undefined;
    if (body.jatakName !== undefined) {
      if (typeof body.jatakName !== "string" || body.jatakName.trim().length < 1 || body.jatakName.trim().length > 100) {
        throw new BadRequestException("jatakName must contain between 1 and 100 characters.");
      }
      jatakName = body.jatakName.trim().replace(/\s+/g, " ");
    }
    return {
      ...(jatakName ? { jatakName } : {}),
      birthPlaceId: body.birthPlaceId,
      localDate: body.localDate,
      localTime: body.localTime,
    };
  }
}
