import { Controller, Get, HttpException, HttpStatus } from "@nestjs/common";
import { DatabaseService } from "./database/database.service";

@Controller("health")
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get("live")
  getLiveness() {
    return {
      status: "ok",
      service: "karma-phal-jyotish-api",
      timestamp: new Date().toISOString(),
    };
  }

  @Get("ready")
  async getReadiness() {
    if (!this.database.configured) {
      throw new HttpException(
        { status: "not_ready", reason: "database_not_configured" },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const connected = await this.database.checkConnection();
    if (!connected) {
      throw new HttpException(
        { status: "not_ready", reason: "database_unavailable" },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { status: "ready", database: "connected" };
  }

  @Get()
  getHealth() {
    return this.getLiveness();
  }
}
