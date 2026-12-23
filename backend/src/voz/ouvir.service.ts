// Jarvis ouve (seção 5.4): o áudio do microfone chega da janela pelo /ws (PCM 16 bits, mono, 16 kHz),
// passa pelo detector de fala, cada trecho é transcrito e só segue se tiver o nome "Jarvis".
// Quem decide o que fazer com o que foi ouvido é a conversa (Tarefa 09), pelo `ouvinte`: em *ouvindo* vale
// sem o nome; em *dormindo*, o que veio sem o nome é descartado na hora (não é gravado, não vai para log
// nem para a tela). Com o microfone fechado (falando, pensando, mudo e 250 ms depois da fala), os quadros
// são ignorados e o detector esquece o que estava ouvindo (para ele não ouvir a si mesmo).
import { Inject, Injectable } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import type { MensagemJanela } from '../../../shared/tipos.js';
import { EventosJarvis } from '../eventos.js';
import { acharAtivacao } from './ativacao.js';
import type { Ativacao } from './ativacao.js';
import { SttService } from './stt.service.js';
import { TtsService } from './tts.service.js';
import { VadService } from './vad.service.js';
import type { DetectorFala } from './vad.service.js';

/** Trechos esperando transcrição além disso são descartados (o reconhecedor ficou para trás). */
const MAXIMO_NA_FILA = 3;

/** Quem recebe o que o microfone ouviu (o orquestrador da conversa). */
export interface OuvinteMicrofone {
  /** O microfone vale agora? Fechado, os quadros são descartados. */
  aberto(): boolean;
  /** Um trecho transcrito, com o resultado da palavra de ativação (null = sem o nome). */
  ouviu(texto: string, ativacao: Ativacao | null): void;
  /** O detector está ouvindo alguém falar neste quadro. */
  vozAgora(): void;
}

/** PCM 16 bits little-endian → float de -1 a 1. */
export function pcm16ParaFloat(dados: Buffer): Float32Array {
  const n = Math.floor(dados.length / 2);
  const saida = new Float32Array(n);
  for (let i = 0; i < n; i++) saida[i] = dados.readInt16LE(i * 2) / 32768;
  return saida;
}

@Injectable()
export class OuvirService implements OnModuleDestroy {
  /** undefined = ainda não tentou criar; null = sem detector (sem modelo). */
  private detector: DetectorFala | null | undefined;
  private naFila = 0;
  private encerrado = false;
  /** Último problema de microfone avisado pela janela (null = funcionando). */
  erroMic: string | null = null;
  /** Sem ouvinte, o microfone só fica fechado enquanto ele fala, e nada do que é ouvido sai daqui. */
  ouvinte: OuvinteMicrofone | null = null;

  private readonly aoReceberAudio = (dados: Buffer) => this.receber(dados);
  private readonly aoReceberMensagem = (mensagem: MensagemJanela) => {
    if (mensagem.tipo !== 'erroMic') return;
    if (mensagem.texto !== this.erroMic) console.warn(`[voz] Microfone indisponível: ${mensagem.texto}`);
    this.erroMic = mensagem.texto;
  };

  constructor(
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
    @Inject(VadService) private readonly vad: VadService,
    @Inject(SttService) private readonly stt: SttService,
    @Inject(TtsService) private readonly tts: TtsService,
  ) {
    this.eventos.on('audioJanela', this.aoReceberAudio);
    this.eventos.on('daJanela', this.aoReceberMensagem);
  }

  onModuleDestroy(): void {
    this.encerrado = true;
    this.eventos.off('audioJanela', this.aoReceberAudio);
    this.eventos.off('daJanela', this.aoReceberMensagem);
  }

  /** Um quadro de áudio da janela. */
  receber(dados: Buffer): void {
    if (this.encerrado || dados.length < 2) return;
    this.erroMic = null;
    if (this.detector === undefined) this.detector = this.vad.criarDetector();
    const detector = this.detector;
    if (!detector) return;
    // Fechado (falando, pensando, mudo…): o microfone é ignorado e o que estava a meio caminho é esquecido.
    if (!this.aberto()) return detector.limpar();
    for (const trecho of detector.aceitar(pcm16ParaFloat(dados))) void this.transcrever(trecho);
    if (detector.ouvindoVoz()) this.ouvinte?.vozAgora();
  }

  private aberto(): boolean {
    if (this.tts.fila.falando) return false;
    return this.ouvinte ? this.ouvinte.aberto() : true;
  }

  private async transcrever(trecho: Float32Array): Promise<void> {
    if (this.naFila >= MAXIMO_NA_FILA) return;
    this.naFila++;
    try {
      const transcritor = await this.stt.transcritor();
      if (!transcritor || this.encerrado) return;
      const texto = await transcritor.transcrever(trecho);
      // Se o microfone fechou enquanto transcrevia (ele começou a falar…), o trecho pode ser a própria voz: descarta.
      if (this.encerrado || !this.aberto()) return;
      this.ouvinte?.ouviu(texto, acharAtivacao(texto));
    } catch {
      // Sem o texto no log: pode ser fala sem o nome.
      console.warn('[voz] O reconhecimento falhou num trecho de fala.');
    } finally {
      this.naFila--;
    }
  }
}
