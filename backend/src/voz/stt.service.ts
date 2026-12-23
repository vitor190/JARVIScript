// Fala para texto (seção 5.4): reconhecedor NeMo transducer em português, offline (sherpa-onnx-node).
// Carrega sem travar a abertura (createAsync) e transcreve com decodeAsync, um trecho por vez.
// O áudio fica só na memória: nunca é gravado nem sai do computador.
import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { gerarBpeVocab, HOTWORDS } from './bpeVocab.js';
import { caminhosModelos, faltando, PASTA_MODELOS } from './caminhosModelos.js';
import { baseTemporaria } from './pastaSegura.js';
import { TAXA_OUVIR } from './vad.service.js';

/** Silêncio acrescentado antes e depois do trecho: melhora muito o acerto de falas curtas. */
const SILENCIO_PONTAS_S = 0.4;

interface FluxoNativo {
  acceptWaveform(onda: { samples: Float32Array; sampleRate: number }): void;
}
interface ReconhecedorNativo {
  createStream(): FluxoNativo;
  decodeAsync(fluxo: FluxoNativo): Promise<{ text?: string }>;
}
interface SherpaAsr {
  OfflineRecognizer: { createAsync(config: unknown): Promise<ReconhecedorNativo> };
}

/** Quem transforma um trecho de fala (float, 16 kHz) em texto. */
export interface Transcritor {
  transcrever(amostras: Float32Array): Promise<string>;
}

/** Põe 0,4 s de silêncio em cada ponta. */
export function comSilencioNasPontas(amostras: Float32Array, taxa = TAXA_OUVIR): Float32Array {
  const pad = Math.round(SILENCIO_PONTAS_S * taxa);
  const saida = new Float32Array(amostras.length + pad * 2);
  saida.set(amostras, pad);
  return saida;
}

class TranscritorSherpa implements Transcritor {
  private fila: Promise<unknown> = Promise.resolve();

  constructor(private readonly nativo: ReconhecedorNativo) {}

  transcrever(amostras: Float32Array): Promise<string> {
    const tarefa = this.fila.then(async () => {
      const fluxo = this.nativo.createStream();
      fluxo.acceptWaveform({ samples: comSilencioNasPontas(amostras), sampleRate: TAXA_OUVIR });
      const resultado = await this.nativo.decodeAsync(fluxo);
      return (resultado.text ?? '').trim();
    });
    this.fila = tarefa.catch(() => undefined);
    return tarefa;
  }
}

/**
 * Carrega o reconhecedor com a configuração [testado] da seção 5.4. Gera o bpeVocab e o hotwordsFile numa
 * pasta temporária sem acento (ver pastaSegura.ts), que é apagada assim que o reconhecedor os lê.
 */
export async function carregarTranscritor(pastaModelos: string): Promise<Transcritor> {
  const arquivos = caminhosModelos(pastaModelos).ouvir;
  const ausentes = faltando(arquivos);
  if (ausentes.length > 0) throw new Error(`faltam arquivos do reconhecimento (rode "npm run modelos"): ${ausentes.join(', ')}`);
  const temporaria = await mkdtemp(path.join(await baseTemporaria(), 'jarvis-ouvir-'));
  try {
    const bpeVocab = path.join(temporaria, 'bpe.vocab');
    const hotwordsFile = path.join(temporaria, 'hotwords.txt');
    await writeFile(bpeVocab, gerarBpeVocab(await readFile(arquivos.tokens, 'utf8')), 'utf8');
    await writeFile(hotwordsFile, HOTWORDS, 'utf8');
    const require = createRequire(import.meta.url);
    const sherpa = require('sherpa-onnx-node') as SherpaAsr;
    const nativo = await sherpa.OfflineRecognizer.createAsync({
      featConfig: { sampleRate: TAXA_OUVIR, featureDim: 80 },
      modelConfig: {
        transducer: { encoder: arquivos.encoder, decoder: arquivos.decoder, joiner: arquivos.joiner },
        tokens: arquivos.tokens,
        modelType: 'nemo_transducer',
        modelingUnit: 'bpe',
        bpeVocab,
        numThreads: 2,
        provider: 'cpu',
        debug: 0,
      },
      decodingMethod: 'modified_beam_search',
      maxActivePaths: 4,
      hotwordsFile,
      hotwordsScore: 3, // 5 já estraga a transcrição
    });
    return new TranscritorSherpa(nativo);
  } finally {
    await rm(temporaria, { recursive: true, force: true });
  }
}

@Injectable()
export class SttService implements OnApplicationBootstrap {
  private carregamento: Promise<Transcritor | null> | null = null;

  constructor(@Inject(PASTA_MODELOS) private readonly pastaModelos: string | null) {}

  onApplicationBootstrap(): void {
    // Não espera: a abertura segue enquanto o reconhecedor carrega.
    void this.transcritor();
  }

  /** Espera o reconhecedor carregar; null se não há modelos ou ele falhou. */
  transcritor(): Promise<Transcritor | null> {
    this.carregamento ??= this.carregar();
    return this.carregamento;
  }

  private async carregar(): Promise<Transcritor | null> {
    if (!this.pastaModelos) return null;
    try {
      return await carregarTranscritor(this.pastaModelos);
    } catch (erro) {
      console.warn(`[voz] Sem o reconhecimento de fala: ${erro instanceof Error ? erro.message : erro}`);
      return null;
    }
  }
}
