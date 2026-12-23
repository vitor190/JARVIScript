// Pasta com acento (Tarefa 12): o espeak-ng-data e os temporários do reconhecedor vão para um caminho sem acento.
// A parte "de verdade" carrega a voz e o reconhecedor com os modelos numa pasta "Instalação" (junção para modelos/).
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { caminhosModelos } from '../src/voz/caminhosModelos.js';
import { baseTemporaria, dadosEspeakSeguros, soAscii } from '../src/voz/pastaSegura.js';
import { carregarTranscritor } from '../src/voz/stt.service.js';

const MODELOS = path.resolve('modelos');
const TEM_MODELOS = existsSync(caminhosModelos(MODELOS).falar.modelo) && existsSync(caminhosModelos(MODELOS).ouvir.encoder);

let raiz = '';
before(async () => {
  raiz = await mkdtemp(path.join(os.tmpdir(), 'jarvis-acento-'));
});
after(async () => {
  await rm(raiz, { recursive: true, force: true });
});

describe('pasta sem acento', () => {
  it('soAscii reconhece acento e cedilha', () => {
    assert.equal(soAscii('C:\\Users\\Vitor\\AppData'), true);
    assert.equal(soAscii('C:\\Users\\João\\AppData'), false);
    assert.equal(soAscii('D:\\Instalação'), false);
  });

  it('origem sem acento é usada como está', async () => {
    assert.equal(await dadosEspeakSeguros('C:\\Programas\\Jarvis\\espeak-ng-data', path.join(raiz, 'nao-usada')), 'C:\\Programas\\Jarvis\\espeak-ng-data');
    assert.equal(existsSync(path.join(raiz, 'nao-usada')), false);
  });

  it('origem com acento é copiada uma vez e refeita quando muda', async () => {
    const origem = path.join(raiz, 'Instalação', 'espeak-ng-data');
    await mkdir(path.join(origem, 'pt'), { recursive: true });
    await writeFile(path.join(origem, 'phontab'), 'v1');
    await writeFile(path.join(origem, 'pt', 'dict'), 'pt');
    const comum = path.join(raiz, 'comum');

    const destino = await dadosEspeakSeguros(origem, comum);
    assert.equal(destino, path.join(comum, 'espeak-ng-data'));
    assert.deepEqual((await readdir(destino)).sort(), ['.origem.json', 'phontab', 'pt']);

    await writeFile(path.join(destino, 'pt', 'marcador'), 'x');
    assert.equal(await dadosEspeakSeguros(origem, comum), destino);
    assert.equal(existsSync(path.join(destino, 'pt', 'marcador')), true, 'reaproveitou a cópia');

    await writeFile(path.join(origem, 'phontab'), 'versao 2');
    await dadosEspeakSeguros(origem, comum);
    assert.equal(existsSync(path.join(destino, 'pt', 'marcador')), false, 'refez a cópia');
    assert.deepEqual((await readdir(comum)).sort(), ['espeak-ng-data']);
  });

  it('temporários vão para a pasta comum quando a do sistema tem acento', async () => {
    const antes = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR };
    const comum = path.join(raiz, 'comum-temp');
    try {
      process.env.TEMP = process.env.TMP = process.env.TMPDIR = path.join(raiz, 'Usuário');
      assert.equal(await baseTemporaria(comum), path.join(comum, 'temp'));
      process.env.TEMP = process.env.TMP = process.env.TMPDIR = raiz;
      assert.equal(await baseTemporaria(comum), os.tmpdir());
    } finally {
      for (const [k, v] of Object.entries(antes)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});

describe('pasta com acento, com os modelos de verdade', { skip: !TEM_MODELOS && 'sem os modelos de voz (rode "npm run modelos")' }, () => {
  it('a voz Piper e o reconhecedor carregam de "Instalação ção"', async () => {
    const pasta = path.join(raiz, 'Instalação ção');
    await mkdir(pasta, { recursive: true });
    const modelos = path.join(pasta, 'modelos');
    await symlink(MODELOS, modelos, 'junction');
    const arquivos = caminhosModelos(modelos).falar;
    const comum = path.join(raiz, 'comum-real');

    const require = createRequire(import.meta.url);
    const sherpa = require('sherpa-onnx-node');
    const tts = await sherpa.OfflineTts.createAsync({
      model: { vits: { model: arquivos.modelo, tokens: arquivos.tokens, dataDir: await dadosEspeakSeguros(arquivos.dadosEspeak, comum) }, numThreads: 2, provider: 'cpu', debug: false },
      maxNumSentences: 1,
    });
    const audio = await tts.generateAsync({ text: 'Olá, senhor.', sid: 0, speed: 1, enableExternalBuffer: false });
    assert.ok(audio.samples.length > 1000);

    // Reconhecedor com o temporário do sistema numa pasta com acento.
    const antes = { TEMP: process.env.TEMP, TMP: process.env.TMP, ProgramData: process.env.ProgramData };
    try {
      process.env.TEMP = process.env.TMP = path.join(pasta, 'Temp');
      process.env.ProgramData = path.join(raiz, 'ProgramData');
      const transcritor = await carregarTranscritor(modelos);
      assert.ok(transcritor);
    } finally {
      for (const [k, v] of Object.entries(antes)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
