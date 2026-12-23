import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module.js';
import { TtsService } from './tts.service.js';

/** Voz do Jarvis: texto para fala (Tarefa 07). O reconhecimento chega na Tarefa 08. */
@Module({
  imports: [ConfigModule],
  providers: [TtsService],
  exports: [TtsService],
})
export class VozModule {}
