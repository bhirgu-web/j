import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  @Get()
  getHealth() {
    return {
      status: "ok",
      service: "karma-phal-jyotish-api",
      timestamp: new Date().toISOString(),
    };
  }
}
