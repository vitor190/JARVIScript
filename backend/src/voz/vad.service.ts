// Detector de fala (VAD Silero, seção 5.4): recebe o áudio do microfone a 16 kHz e devolve os trechos
// em que alguém falou, já recortados. Roda no backend; nada é gravado em disco.
import { Inject, Injectable } from '@nestjs/common';
import { createRequire } from 'node:module';
import { caminhosModelos, faltando, PASTA_MODELOS } from './caminhosModelos.js';

export const TAXA_OUVIR = 16_000;
const TAMANHO_JANELA = 512;

/** O pedaço do `sherpa-onnx-node` 1.13.8 usado aqui (CommonJS, sem tipos). */
interface VadNativo {
  acceptWaveform(amostras: Float32Array): void;
  isEmpty(): boolean;
  front(enableExternalBuffer?: boolean): { start: number; samples: Float32Array };
  pop(): void;
  reset(): void;
  isDetected(): boolean;
}
interface SherpaVad {
  Vad: new (config: unknown, segundosBuffer: number) => VadNativo;
}

/** Configuração [testado] da seção 5.4. */
export function configVad(modelo: string) {
  return {
    sileroVad: {
      model: modelo,
      threshold: 0.5,
      minSilenceDuration: 0.7,
      minSpeechDuration: 0.25,
      maxSpeechDuration: 20,
      windowSize: TAMANHO_JANELA,
    },
    sampleRate: TAXA_OUVIR,
    numThreads: 1,
    provider: 'cpu',
    debug: false,
  };
}

/** Um fluxo de áudio: guarda o que ainda não completou uma janela de 512 amostras. */
export class DetectorFala {
  private sobra = new Float32Array(0);

  constructor(private readonly vad: VadNativo) {}

  /** Recebe amostras (float, 16 kHz) e devolve os trechos de fala que terminaram. */
  aceitar(amostras: Float32Array): Float32Array[] {
    const juntas = new Float32Array(this.sobra.length + amostras.length);
    juntas.set(this.sobra);
    juntas.set(amostras, this.sobra.length);
    let i = 0;
    for (; i + TAMANHO_JANELA <= juntas.length; i += TAMANHO_JANELA) {
      this.vad.acceptWaveform(juntas.subarray(i, i + TAMANHO_JANELA));
    }
    this.sobra = juntas.slice(i);
    const trechos: Float32Array[] = [];
    while (!this.vad.isEmpty()) {
      // [testado] No Electron, front(false): sem buffer externo.
      trechos.push(Float32Array.from(this.vad.front(false).samples));
      this.vad.pop();
    }
    return trechos;
  }

  /** true enquanto o detector acha que alguém está falando agora. */
  ouvindoVoz(): boolean {
    return this.vad.isDetected();
  }

  /** Esquece o que estava ouvindo (ex.: enquanto o Jarvis fala). */
  limpar(): void {
    this.sobra = new Float32Array(0);
    this.vad.reset();
  }
}

@Injectable()
export class VadService {
  constructor(@Inject(PASTA_MODELOS) private readonly pastaModelos: string | null) {}

  /** Cria um detector, ou null se o modelo não estiver disponível (o motivo vai para o log). */
  criarDetector(): DetectorFala | null {
    if (!this.pastaModelos) return null;
    try {
      const { modelo } = caminhosModelos(this.pastaModelos).vad;
      if (faltando({ modelo }).length > 0) throw new Error(`falta ${modelo} (rode "npm run modelos")`);
      const require = createRequire(import.meta.url);
      const sherpa = require('sherpa-onnx-node') as SherpaVad;
      return new DetectorFala(new sherpa.Vad(configVad(modelo), 60));
    } catch (erro) {
      console.warn(`[voz] Sem o detector de fala: ${erro instanceof Error ? erro.message : erro}`);
      return null;
    }
  }
}
