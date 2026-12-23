// Caminhos sem acento para a parte do sherpa-onnx que não aceita acento no Windows (testado na Tarefa 12):
// a pasta de dados do conversor de fonemas (espeak-ng-data) e os arquivos temporários do reconhecedor
// (bpeVocab, hotwordsFile). Os modelos .onnx e os tokens funcionam em qualquer pasta.
// Com acento no caminho (ex.: usuário "João"), a voz para de vez e o reconhecedor derruba o backend.
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const MARCA = '.origem.json';

/** O caminho só tem caracteres ASCII (sem "ç", "ã", "é"…). */
export function soAscii(caminho: string): boolean {
  return /^[\x20-\x7e]*$/.test(caminho);
}

/** `%ProgramData%\Jarvis Script`: fora da pasta do usuário, sempre sem acento e gravável sem administrador. */
export function pastaComum(): string {
  const base = process.env.ProgramData || process.env.ALLUSERSPROFILE || 'C:\\ProgramData';
  return path.join(soAscii(base) ? base : 'C:\\ProgramData', 'Jarvis Script');
}

/** Pasta-base para temporários: a do sistema se não tiver acento; senão, `<pastaComum>\temp`. */
export async function baseTemporaria(comum = pastaComum()): Promise<string> {
  const sistema = os.tmpdir();
  if (soAscii(sistema)) return sistema;
  const pasta = path.join(comum, 'temp');
  await mkdir(pasta, { recursive: true });
  return pasta;
}

/**
 * Devolve uma pasta do espeak-ng-data que o sherpa-onnx consegue abrir. Sem acento: a própria origem.
 * Com acento: uma cópia em `<pastaComum>\espeak-ng-data` (~18 MB), refeita só quando a origem muda
 * (outra pasta de instalação ou outra versão do modelo).
 */
export async function dadosEspeakSeguros(origem: string, comum = pastaComum()): Promise<string> {
  if (soAscii(origem)) return origem;
  const destino = path.join(comum, 'espeak-ng-data');
  const fonte = await stat(path.join(origem, 'phontab'));
  const marca = JSON.stringify({ origem, tamanho: fonte.size, alterado: fonte.mtimeMs });
  try {
    if ((await readFile(path.join(destino, MARCA), 'utf8')) === marca) return destino;
  } catch {
    // sem cópia ainda (ou cópia pela metade): copia de novo
  }
  const provisoria = `${destino}.copiando-${process.pid}`;
  await rm(provisoria, { recursive: true, force: true });
  await cp(origem, provisoria, { recursive: true });
  await writeFile(path.join(provisoria, MARCA), marca, 'utf8');
  if (existsSync(destino)) await rm(destino, { recursive: true, force: true });
  await rename(provisoria, destino);
  return destino;
}
