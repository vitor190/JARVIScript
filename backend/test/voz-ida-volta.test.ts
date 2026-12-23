// Ida e volta (Tarefa 08): gera frases com a voz do Jarvis (Piper), transcreve com o reconhecedor e confere
// a palavra de ativação. Depois, o mesmo pelo /ws, como a janela manda: quadros PCM 16 bits a 16 kHz.
// Precisa dos modelos (npm run modelos); sem eles, os testes são pulados.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { WebSocket } from 'ws';
import type { EventoServidor } from '../../shared/tipos.js';
import { criarApp, escutar } from '../src/app.js';
import { EventosJarvis } from '../src/eventos.js';
import { RelogioControlavel } from '../src/relogio.js';
import { acharAtivacao } from '../src/voz/ativacao.js';
import { caminhosModelos } from '../src/voz/caminhosModelos.js';
import { carregarTranscritor } from '../src/voz/stt.service.js';
import type { Transcritor } from '../src/voz/stt.service.js';
import { TAXA_OUVIR } from '../src/voz/vad.service.js';

const PASTA_MODELOS = path.resolve('modelos');
const arquivos = caminhosModelos(PASTA_MODELOS);
const TEM_MODELOS = [arquivos.falar.modelo, arquivos.ouvir.encoder, arquivos.vad.modelo].every((a) => existsSync(a));
const pular = TEM_MODELOS ? false : 'sem os modelos de voz (rode "npm run modelos")';

interface Tts {
  generateAsync(p: { text: string; sid: number; speed: number; enableExternalBuffer: boolean }): Promise<{ samples: Float32Array; sampleRate: number }>;
}

/** Reamostragem linear (a voz sai a 22050 Hz; o microfone chega a 16 kHz). */
function reamostrar(amostras: Float32Array, de: number, para: number): Float32Array {
  if (de === para) return amostras;
  const n = Math.floor((amostras.length * para) / de);
  const saida = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const pos = (i * de) / para;
    const a = Math.floor(pos);
    const t = pos - a;
    saida[i] = (amostras[a] ?? 0) * (1 - t) + (amostras[a + 1] ?? amostras[a] ?? 0) * t;
  }
  return saida;
}

function paraPcm16(amostras: Float32Array): Buffer {
  const b = Buffer.alloc(amostras.length * 2);
  for (let i = 0; i < amostras.length; i++) {
    const v = Math.max(-1, Math.min(1, amostras[i]!));
    b.writeInt16LE(Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), i * 2);
  }
  return b;
}

let tts: Tts;
let transcritor: Transcritor;

async function falar(texto: string): Promise<Float32Array> {
  // "Járvis": a voz Piper lê "Jarvis" como oxítona (jar-VIS); quem fala diz JAR-vis.
  const { samples, sampleRate } = await tts.generateAsync({ text: texto.replaceAll('Jarvis', 'Járvis'), sid: 0, speed: 1, enableExternalBuffer: false });
  return reamostrar(samples, sampleRate, TAXA_OUVIR);
}

describe('voz: ida e volta com a voz do Jarvis', { skip: pular }, () => {
  before(async () => {
    const require = createRequire(import.meta.url);
    const sherpa = require('sherpa-onnx-node') as { OfflineTts: { createAsync(c: unknown): Promise<Tts> } };
    [tts, transcritor] = await Promise.all([
      sherpa.OfflineTts.createAsync({
        model: { vits: { model: arquivos.falar.modelo, tokens: arquivos.falar.tokens, dataDir: arquivos.falar.dadosEspeak }, numThreads: 2, provider: 'cpu' },
        maxNumSentences: 1,
      }),
      carregarTranscritor(PASTA_MODELOS),
    ]);
  });

  const comNome = [
    ['Jarvis, que horas são?', /horas/i],
    ['Jarvis, o que eu tenho para hoje?', /hoje/i],
    ['Jarvis, me lembra de ligar pro dentista amanhã às três da tarde.', /dentista/i],
    ['Que horas são, Jarvis?', /horas/i],
  ] as const;

  for (const [frase, esperado] of comNome) {
    it(`"${frase}" acorda o Jarvis e o pedido sai sem o nome`, async () => {
      const texto = await transcritor.transcrever(await falar(frase));
      const ativacao = acharAtivacao(texto);
      assert.ok(ativacao, `não reconheceu o nome em "${texto}"`);
      assert.match(ativacao.pedido, esperado, `pedido "${ativacao.pedido}" (transcrito: "${texto}")`);
    });
  }

  it('"Jarvis" sozinho acorda, com pedido vazio', async () => {
    const texto = await transcritor.transcrever(await falar('Jarvis.'));
    const ativacao = acharAtivacao(texto);
    assert.ok(ativacao, `não reconheceu o nome em "${texto}"`);
    assert.equal(ativacao.pedido, '');
  });

  for (const frase of ['As chaves estão em cima da mesa.', 'Eu já vi esse filme ontem.', 'Já avisei o João sobre a festa.']) {
    it(`"${frase}" não acorda`, async () => {
      const texto = await transcritor.transcrever(await falar(frase));
      assert.equal(acharAtivacao(texto), null, `acordou com "${texto}"`);
    });
  }
});

describe('voz: microfone pelo /ws', { skip: pular }, () => {
  const TOKEN = 'token-de-teste-ouvir-321';
  let app: INestApplication;
  let ws: WebSocket;
  const recebidos: EventoServidor[] = [];

  before(async () => {
    app = await criarApp({
      token: TOKEN,
      origens: [],
      arquivoBanco: ':memory:',
      relogio: new RelogioControlavel('2026-12-23T14:00'),
      eventos: new EventosJarvis(),
      pastaModelos: PASTA_MODELOS,
    });
    const porta = await escutar(app);
    // Sem saudação: enquanto ele fala, o microfone é ignorado.
    const r = await fetch(`http://127.0.0.1:${porta}/api/config`, {
      method: 'PATCH',
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify({ saudacao: false }),
    });
    assert.ok(r.ok);
    ws = new WebSocket(`ws://127.0.0.1:${porta}/ws?token=${TOKEN}`);
    ws.on('message', (dados) => recebidos.push(JSON.parse(String(dados)) as EventoServidor));
    await new Promise((r2) => ws.once('open', r2));
    // Carregando a voz, o microfone ainda não vale (Tarefa 09).
    assert.ok(await ate(() => recebidos.some((e) => e.tipo === 'estado' && e.estado === 'dormindo'), 30_000), 'não chegou a dormindo');
  });

  after(async () => {
    ws?.terminate();
    await app?.close();
  });

  /** Manda a frase como o microfone: silêncio, fala, silêncio, em quadros de 100 ms. */
  async function mandarComoMicrofone(frase: string): Promise<void> {
    const fala = await falar(frase);
    const silencio = new Float32Array(TAXA_OUVIR);
    const tudo = new Float32Array(silencio.length * 2 + fala.length);
    tudo.set(fala, silencio.length);
    const pcm = paraPcm16(tudo);
    const quadro = (TAXA_OUVIR / 10) * 2;
    for (let i = 0; i < pcm.length; i += quadro) ws.send(pcm.subarray(i, i + quadro));
  }

  async function ate(condicao: () => boolean, limiteMs: number): Promise<boolean> {
    const inicio = Date.now();
    while (!condicao()) {
      if (Date.now() - inicio > limiteMs) return false;
      await esperar(50);
    }
    return true;
  }

  it('fala com o nome vira o evento transcricao, com o pedido', async () => {
    await mandarComoMicrofone('Jarvis, que horas são?');
    const chegou = await ate(() => recebidos.some((e) => e.tipo === 'transcricao'), 20_000);
    assert.ok(chegou, 'não chegou transcricao');
    const t = recebidos.find((e) => e.tipo === 'transcricao') as Extract<EventoServidor, { tipo: 'transcricao' }>;
    assert.ok(acharAtivacao(t.texto));
    assert.match(t.pedido, /horas/i);
  });

  it('fala sem o nome é descartada: nada na tela nem no log', async () => {
    const antes = recebidos.length;
    const registros: string[] = [];
    const originais = { log: console.log, warn: console.warn, error: console.error, info: console.info };
    for (const nome of ['log', 'warn', 'error', 'info'] as const) {
      console[nome] = (...args: unknown[]) => void registros.push(args.map(String).join(' '));
    }
    try {
      await mandarComoMicrofone('As chaves estão em cima da mesa.');
      await esperar(6000);
    } finally {
      Object.assign(console, originais);
    }
    assert.deepEqual(recebidos.slice(antes).filter((e) => e.tipo === 'transcricao'), []);
    assert.deepEqual(registros.filter((r) => /chave|mesa/i.test(r)), [], 'o texto ouvido não pode ir para o log');
  });

  it('enquanto ele fala, o microfone é ignorado', async () => {
    const antes = recebidos.length;
    const tts2 = app.get((await import('../src/voz/tts.service.js')).TtsService);
    tts2.falar('Um momento, senhor, estou falando uma frase um pouco mais longa para o teste.');
    await ate(() => tts2.fila.falando, 2000);
    await mandarComoMicrofone('Jarvis, que horas são?');
    await esperar(4000);
    assert.deepEqual(recebidos.slice(antes).filter((e) => e.tipo === 'transcricao'), []);
    tts2.fila.parar();
  });
});
