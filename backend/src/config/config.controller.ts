import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import type { RespostaConfig } from '../../../shared/tipos.js';
import { ConfigService } from './config.service.js';

@Controller('config')
export class ConfigController {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  @Get()
  ler(): RespostaConfig {
    return this.config.resposta();
  }

  @Patch()
  alterar(@Body() corpo: unknown): RespostaConfig {
    return this.config.alterar(corpo);
  }
}
