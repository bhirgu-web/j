import { Module } from "@nestjs/common";
import { BirthLocationController } from "./birth-location.controller";
import { BirthLocationService } from "./birth-location.service";

@Module({
  controllers: [BirthLocationController],
  providers: [BirthLocationService],
  exports: [BirthLocationService],
})
export class AstrologyModule {}
