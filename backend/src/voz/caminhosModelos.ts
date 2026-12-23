// Onde ficam os arquivos dos modelos de voz. Os nomes são os que scripts/baixar-modelos.mjs grava.
import { existsSync } from 'node:fs';
import path from 'node:path';

export interface CaminhosModelos {
  vad: { modelo: string };
  ouvir: { encoder: string; decoder: string; joiner: string; tokens: string };
  falar: { modelo: string; tokens: string; dadosEspeak: string };
}

/** Chave de injeção da pasta dos modelos (null = não informada: sem voz própria). */
export const PASTA_MODELOS = Symbol('PASTA_MODELOS');

export function caminhosModelos(pasta: string): CaminhosModelos {
  return {
    vad: { modelo: path.join(pasta, 'vad', 'silero_vad.onnx') },
    ouvir: {
      encoder: path.join(pasta, 'ouvir', 'encoder.int8.onnx'),
      decoder: path.join(pasta, 'ouvir', 'decoder.int8.onnx'),
      joiner: path.join(pasta, 'ouvir', 'joiner.int8.onnx'),
      tokens: path.join(pasta, 'ouvir', 'tokens.txt'),
    },
    falar: {
      modelo: path.join(pasta, 'falar', 'modelo.onnx'),
      tokens: path.join(pasta, 'falar', 'tokens.txt'),
      dadosEspeak: path.join(pasta, 'falar', 'espeak-ng-data'),
    },
  };
}

/** Lista os arquivos que faltam de um grupo (vazia = tudo presente). */
export function faltando(grupo: Record<string, string>): string[] {
  return Object.values(grupo).filter((arquivo) => !existsSync(arquivo));
}
