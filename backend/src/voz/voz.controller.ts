import { Controller, HttpCode, Inject, Post } from '@nestjs/common';
import type { ResultadoTesteChave } from '../../../shared/tipos.js';
import { ConfigService } from '../config/config.service.js';
import { TtsService } from './tts.service.js';

/** Frase do teste de voz (boas-vindas e Ajustes). */
export function fraseTesteVoz(tratamento: string): string {
  return `Olá, ${tratamento}. Esta é a minha voz. Se está me ouvindo bem, estamos prontos.`;
}

/** POST /api/voz/testar: o Jarvis fala uma frase de teste, na velocidade dos ajustes. */
@Controller('voz')
export class VozController {
  constructor(
    @Inject(TtsService) private readonly tts: TtsService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  @Post('testar')
  @HttpCode(200)
  testar(): ResultadoTesteChave {
    const { vozLigada, tratamento } = this.config.ajustes();
    if (!vozLigada) return { ok: false, mensagem: 'A voz está desligada. Ligue "Voz ligada" em Ajustes e teste de novo.' };
    if (this.tts.falar(fraseTesteVoz(tratamento)) === null) {
      return { ok: false, mensagem: 'A voz não está disponível agora. Feche e abra o Jarvis de novo.' };
    }
    if (this.tts.vozPropria === false) {
      return {
        ok: true,
        mensagem: 'Falando com a voz do Windows: a voz própria do Jarvis não carregou. Reinstale o Jarvis (no desenvolvimento, rode "npm run modelos").',
      };
    }
    return { ok: true, mensagem: this.tts.vozPropria === null ? 'A voz ainda está carregando: ela fala em seguida.' : 'Falando agora. Não ouviu? Confira o volume e a saída de som do Windows.' };
  }
}
