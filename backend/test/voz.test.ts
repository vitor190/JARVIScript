import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { WebSocket } from 'ws';
import type { EventoServidor } from '../../shared/tipos.js';
import { criarApp, escutar } from '../src/app.js';
import { EventosJarvis } from '../src/eventos.js';
import { LembretesService } from '../src/lembretes/lembretes.service.js';
import { RelogioControlavel } from '../src/relogio.js';
import { falaDoLembrete, paraWav, textoSaudacao } from '../src/voz/tts.service.js';

const TOKEN = 'token-de-teste-voz-789';
const PASTA_MODELOS = path.resolve('modelos');
const TEM_MODELOS = existsSync(path.join(PASTA_MODELOS, 'falar', 'modelo.onnx'));

const abertos: { app: INestApplication; ws: WebSocket[] }[] = [];

afterEach(async () => {
  while (abertos.length) {
    const { app, ws } = abertos.pop()!;
    for (const w of ws) w.terminate();
    await app.close();
  }
});

async function subir({ pastaModelos = null as string | null, ajustes = {} as Record<string, unknown> } = {}) {
  const eventos = new EventosJarvis();
  const relogio = new RelogioControlavel('2026-12-23T14:00');
  const app = await criarApp({ token: TOKEN, origens: [], arquivoBanco: ':memory:', relogio, eventos, pastaModelos });
  const porta = await escutar(app);
  const aberto = { app, ws: [] as WebSocket[] };
  abertos.push(aberto);

  async function api(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const r = await fetch(`http://127.0.0.1:${porta}/api${caminho}`, {
      method: metodo,
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const texto = await r.text();
    assert.ok(r.ok, `${metodo} ${caminho} falhou: ${texto}`);
    return JSON.parse(texto);
  }
  if (Object.keys(ajustes).length > 0) await api('PATCH', '/config', ajustes);

  /** Abre o /ws como a janela e guarda tudo que chega. */
  async function janela() {
    const ws = new WebSocket(`ws://127.0.0.1:${porta}/ws?token=${TOKEN}`);
    aberto.ws.push(ws);
    const recebidos: EventoServidor[] = [];
    ws.on('message', (dados) => recebidos.push(JSON.parse(String(dados)) as EventoServidor));
    await new Promise((r) => ws.once('open', r));
    const enviar = (msg: unknown) => ws.send(JSON.stringify(msg));
    const falas = () => recebidos.filter((e) => e.tipo === 'audio' || e.tipo === 'falaSistema');
    return { ws, recebidos, enviar, falas };
  }
  return { app, api, eventos, relogio, janela };
}

async function ate(condicao: () => boolean, limiteMs = 5000): Promise<void> {
  const inicio = Date.now();
  while (!condicao()) {
    if (Date.now() - inicio > limiteMs) throw new Error('tempo esgotado esperando a condição');
    await esperar(10);
  }
}

type FalaSistema = Extract<EventoServidor, { tipo: 'falaSistema' }>;
type Audio = Extract<EventoServidor, { tipo: 'audio' }>;

describe('voz: textos', () => {
  it('saudação pela hora, com o tratamento', () => {
    assert.equal(textoSaudacao(8, 'senhor'), 'Bom dia, senhor. Estou à disposição.');
    assert.equal(textoSaudacao(14, 'Vitor'), 'Boa tarde, Vitor. Estou à disposição.');
    assert.equal(textoSaudacao(23, 'senhor'), 'Boa noite, senhor. Estou à disposição.');
    assert.equal(textoSaudacao(3, 'senhor'), 'Boa noite, senhor. Estou à disposição.');
  });

  it('fala do lembrete e dos perdidos', () => {
    const t = { titulo: 'Dentista' } as never;
    assert.equal(
      falaDoLembrete({ tarefas: [t], perdidos: false, titulo: 'Lembrete: Dentista', corpo: 'Hoje às 15:00' }, 'senhor'),
      'Lembrete, senhor: Dentista. Hoje às 15:00.',
    );
    assert.equal(
      falaDoLembrete({ tarefas: [t, t], perdidos: true, titulo: 'x', corpo: 'Dentista (hoje às 09:00)\nMercado' }, 'senhor'),
      'Senhor, enquanto o computador estava desligado, venceram 2 lembretes: Dentista (hoje às 09:00); Mercado.',
    );
  });

  it('WAV PCM 16 bits mono com cabeçalho certo', () => {
    const wav = paraWav(new Float32Array([0, 1, -1, 0.5]), 22050);
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
    assert.equal(wav.readUInt32LE(24), 22050);
    assert.equal(wav.readUInt32LE(40), 8);
    assert.deepEqual([wav.readInt16LE(44), wav.readInt16LE(46), wav.readInt16LE(48)], [0, 32767, -32768]);
  });
});

describe('voz: sem a voz própria (reserva speechSynthesis)', () => {
  it('saúda ao abrir a primeira janela, uma vez só', async () => {
    const { janela } = await subir();
    const a = await janela();
    await ate(() => a.falas().length === 1);
    const saudacao = a.falas()[0] as FalaSistema;
    assert.equal(saudacao.tipo, 'falaSistema');
    assert.equal(saudacao.texto, 'Boa tarde, senhor. Estou à disposição.');
    assert.equal(saudacao.velocidade, 1);
    assert.ok(a.recebidos.some((e) => e.tipo === 'estado'), 'a janela recebe o estado ao conectar');
    a.enviar({ tipo: 'fimFala', fala: saudacao.fala });

    const b = await janela();
    await esperar(150);
    assert.equal(b.falas().length, 0, 'a segunda janela não ganha outra saudação');
  });

  it('fala a resposta do pedido, mas nunca o aviso de "Respondi sem IA"', async () => {
    const { api, janela } = await subir({ ajustes: { saudacao: false } });
    const j = await janela();
    await api('POST', '/conversa', { texto: 'anota comprar pão amanhã às 9h' });
    await ate(() => j.falas().length === 1);
    const fala = j.falas()[0] as FalaSistema;
    assert.equal(fala.tipo, 'falaSistema');
    assert.match(fala.texto, /comprar pão/i);
    assert.match(fala.texto, /9 horas/);
    assert.doesNotMatch(fala.texto, /09:00/);
    // O aviso de plano B (sem chave) chegou à tela, mas não foi falado.
    assert.ok(j.recebidos.some((e) => e.tipo === 'aviso' && e.texto.startsWith('Respondi sem IA')));
    assert.ok(j.falas().every((e) => e.tipo !== 'falaSistema' || !e.texto.includes('Respondi sem IA')));
  });

  it('fala os lembretes', async () => {
    const { api, app, relogio, janela } = await subir({ ajustes: { saudacao: false } });
    const j = await janela();
    await api('POST', '/tarefas', { titulo: 'Ligar para o banco', hora: '14:30' });
    relogio.definir('2026-12-23T14:30');
    app.get(LembretesService).verificar();
    await ate(() => j.falas().length === 1);
    assert.equal((j.falas()[0] as FalaSistema).texto, 'Lembrete, senhor: Ligar para o banco. Hoje às 14 e 30.');
  });

  it('"parar" da janela esvazia a fila e manda pararAudio', async () => {
    const { app, janela } = await subir({ ajustes: { saudacao: false } });
    const { TtsService } = await import('../src/voz/tts.service.js');
    const tts = app.get(TtsService);
    const j = await janela();
    tts.falar('Primeira fala, bem comprida, para não acabar sozinha logo.');
    tts.falar('Segunda fala, que nunca deveria chegar.');
    await ate(() => j.falas().length === 1);
    j.enviar({ tipo: 'parar' });
    await ate(() => j.recebidos.some((e) => e.tipo === 'pararAudio'));
    await esperar(200);
    assert.equal(j.falas().length, 1);
    assert.equal(tts.fila.falando, false);
  });

  it('com a voz desligada, não fala nada', async () => {
    const { api, janela } = await subir({ ajustes: { vozLigada: false } });
    const j = await janela();
    await api('POST', '/conversa', { texto: 'o que tenho hoje?' });
    await esperar(200);
    assert.equal(j.falas().length, 0);
  });

  it('mensagens estranhas da janela são ignoradas', async () => {
    const { janela } = await subir({ ajustes: { saudacao: false } });
    const j = await janela();
    j.ws.send('não é json');
    j.enviar({ tipo: 'fimFala', fala: 'x' });
    j.enviar({ tipo: 'outra' });
    await esperar(100);
    assert.equal(j.ws.readyState, WebSocket.OPEN);
  });
});

describe('voz: Piper de verdade (precisa de "npm run modelos")', { skip: !TEM_MODELOS && 'modelos não baixados' }, () => {
  it('gera WAV com som, frase a frase, sem travar o processo', async () => {
    const { app, janela } = await subir({ pastaModelos: PASTA_MODELOS, ajustes: { saudacao: false } });
    const { TtsService } = await import('../src/voz/tts.service.js');
    const tts = app.get(TtsService);
    const j = await janela();

    // Conta "batidas" do relógio do processo durante a síntese: se a síntese travasse a thread, não haveria.
    let batidas = 0;
    const relogio = setInterval(() => batidas++, 10);
    const inicio = Date.now();
    const id = tts.falar('Anotado, senhor. Dentista amanhã às 15:00. Quer que eu avise trinta minutos antes?');
    await ate(() => j.falas().length === 3, 60_000);
    const total = Date.now() - inicio;
    clearInterval(relogio);

    const audios = j.falas() as Audio[];
    assert.ok(audios.every((a) => a.tipo === 'audio' && a.fala === id));
    assert.deepEqual(audios.map((a) => a.ultimo), [false, false, true]);
    for (const a of audios) {
      const wav = Buffer.from(a.wav, 'base64');
      assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
      const taxa = wav.readUInt32LE(24);
      const amostras = wav.readUInt32LE(40) / 2;
      const segundos = amostras / taxa;
      assert.ok(segundos > 0.4 && segundos < 15, `duração estranha: ${segundos} s`);
      let pico = 0;
      for (let i = 44; i < wav.length; i += 2) pico = Math.max(pico, Math.abs(wav.readInt16LE(i)));
      assert.ok(pico > 1000, `áudio quase mudo (pico ${pico})`);
    }
    assert.ok(batidas > total / 10 / 4, `o processo travou durante a síntese (${batidas} batidas em ${total} ms)`);
    assert.equal(tts.vozPropria, true);
    j.enviar({ tipo: 'fimFala', fala: id });
  });
});
