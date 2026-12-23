import { Module } from '@nestjs/common';
import { IaModule } from '../assistente/ia.module.js';
import { ConfigController } from './config.controller.js';
import { ConfigService } from './config.service.js';

@Module({
  imports: [IaModule],
  controllers: [ConfigController],
  providers: [ConfigService],
  exports: [ConfigService, IaModule],
})
export class ConfigModule {}
