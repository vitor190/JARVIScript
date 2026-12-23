import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { INestApplication } from '@nestjs/common';
import { WebSocket } from 'ws';
import { criarApp, escutar } from '../src/app.js';
import { EventosJarvis } from '../src/eventos.js';
import { RelogioControlavel } from '../src/relogio.js';

const TOKEN = 'token-de-teste-ws-456';
const ORIGEM = 'app://jarvis';

let app: INestApplication | null = null;

afterEach(async () => {
  await app?.close();
  app = null;
});

async function subir() {
  const eventos = new EventosJarvis();
  app = await criarApp({
    token: TOKEN,
    origens: [ORIGEM],
    arquivoBanco: ':memory:',
    relogio: new RelogioControlavel('2026-12-23T14:00'),
    eventos,
  });
  const porta = await escutar(app);
  return { porta, eventos };
}

/** Abre o socket e resolve com ele aberto, ou rejeita com o status HTTP da recusa. */
function conectar(url: string, origem?: string): Promise<WebSocket> {
  return new Promise((resolver, rejeitar) => {
    const ws = new WebSocket(url, origem ? { origin: origem } : {});
    ws.once('open', () => resolver(ws));
    ws.once('unexpected-response', (_pedido, resposta) => {
      rejeitar(new Error(`status ${resposta.statusCode}`));
      ws.terminate();
    });
    ws.once('error', rejeitar);
  });
}

function proximaMensagem(ws: WebSocket): Promise<unknown> {
  return new Promise((resolver) => ws.once('message', (dados) => resolver(JSON.parse(String(dados)))));
}

describe('WebSocket /ws', () => {
  it('recusa sem token, com token errado, em outro caminho ou de outra origem', async () => {
    const { porta } = await subir();
    const base = `ws://127.0.0.1:${porta}`;
    await assert.rejects(conectar(`${base}/ws`), /status 401/);
    await assert.rejects(conectar(`${base}/ws?token=errado`), /status 401/);
    await assert.rejects(conectar(`${base}/outro?token=${TOKEN}`), /status 404/);
    await assert.rejects(conectar(`${base}/ws?token=${TOKEN}`, 'https://site-qualquer.com'), /status 403/);
  });

  it('com token, recebe "tarefas" quando uma tarefa muda por HTTP', async () => {
    const { porta } = await subir();
    const ws = await conectar(`ws://127.0.0.1:${porta}/ws?token=${TOKEN}`, ORIGEM);
    const mensagem = proximaMensagem(ws);
    const r = await fetch(`http://127.0.0.1:${porta}/api/tarefas`, {
      method: 'POST',
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify({ titulo: 'Entregar relatório' }),
    });
    assert.equal(r.status, 201);
    assert.deepEqual(await mensagem, { tipo: 'tarefas' });
    ws.close();
  });

  it('repassa "config" e fecha os sockets quando o app fecha', async () => {
    const { porta, eventos } = await subir();
    const ws = await conectar(`ws://127.0.0.1:${porta}/ws?token=${TOKEN}`);
    const mensagem = proximaMensagem(ws);
    eventos.emit('config');
    assert.deepEqual(await mensagem, { tipo: 'config' });
    const fechou = new Promise((resolver) => ws.once('close', resolver));
    await app?.close();
    app = null;
    await fechou;
    assert.equal(eventos.listenerCount('tarefas'), 0);
  });
});

describe('mensagens da janela', () => {
  it('aceita parar, fimFala, ativar, mudo e erroMic; recusa o resto', async () => {
    const { lerMensagemJanela } = await import('../src/ws/gateway.js');
    assert.deepEqual(lerMensagemJanela('{"tipo":"parar"}'), { tipo: 'parar' });
    assert.deepEqual(lerMensagemJanela('{"tipo":"fimFala","fala":3}'), { tipo: 'fimFala', fala: 3 });
    assert.deepEqual(lerMensagemJanela('{"tipo":"ativar"}'), { tipo: 'ativar' });
    assert.deepEqual(lerMensagemJanela('{"tipo":"mudo","valor":true}'), { tipo: 'mudo', valor: true });
    assert.deepEqual(lerMensagemJanela('{"tipo":"erroMic","texto":" Sem microfone. "}'), { tipo: 'erroMic', texto: 'Sem microfone.' });
    assert.equal(lerMensagemJanela('{"tipo":"mudo","valor":"sim"}'), null);
    assert.equal(lerMensagemJanela('{"tipo":"erroMic","texto":""}'), null);
    assert.equal(lerMensagemJanela('{"tipo":"fimFala","fala":1.5}'), null);
    assert.equal(lerMensagemJanela('{"tipo":"outro"}'), null);
    assert.equal(lerMensagemJanela('não é json'), null);
    assert.equal(lerMensagemJanela('{"tipo":"erroMic","texto":"' + 'x'.repeat(400) + '"}')?.tipo, 'erroMic');
  });

  it('quadros binários viram o evento interno audioJanela', async () => {
    const { porta, eventos } = await subir();
    const ws = await conectar(`ws://127.0.0.1:${porta}/ws?token=${TOKEN}`, ORIGEM);
    const chegou = new Promise<Buffer>((r) => eventos.once('audioJanela', r));
    ws.send(Buffer.from([1, 0, 2, 0]));
    assert.deepEqual([...(await chegou)], [1, 0, 2, 0]);
    ws.terminate();
  });
});
