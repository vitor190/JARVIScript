import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module.js';
import { OuvirService } from './ouvir.service.js';
import { SttService } from './stt.service.js';
import { TtsService } from './tts.service.js';
import { VozController } from './voz.controller.js';
import { VadService } from './vad.service.js';

/** Voz do Jarvis: texto para fala (Tarefa 07) e ouvir pelo microfone (Tarefa 08). */
@Module({
  imports: [ConfigModule],
  controllers: [VozController],
  providers: [TtsService, VadService, SttService, OuvirService],
  exports: [TtsService, OuvirService],
})
export class VozModule {}
