// Conversa completa pelo app (Tarefa 09): o que o microfone ouviu vira pedido ao assistente, a resposta é
// falada e o estado anunciado às janelas; `ativar`, `parar` e `mudo` da janela; lembretes esperando.
// Sem modelos: a fala sai como `falaSistema` e o ouvido entra direto pelo ouvinte do OuvirService.
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { WebSocket } from 'ws';
import type { EstadoJarvis, EventoServidor, Tarefa } from '../../shared/tipos.js';
import { criarApp, escutar } from '../src/app.js';
import { OrquestradorConversa } from '../src/conversa/orquestrador.js';
import { EventosJarvis } from '../src/eventos.js';
import { LembretesService } from '../src/lembretes/lembretes.service.js';
import { RelogioControlavel } from '../src/relogio.js';
import { acharAtivacao } from '../src/voz/ativacao.js';
import { OuvirService } from '../src/voz/ouvir.service.js';

const TOKEN = 'token-de-teste-conversa-voz-55';
const abertos: { app: INestApplication; ws: WebSocket[] }[] = [];

afterEach(async () => {
  while (abertos.length) {
    const { app, ws } = abertos.pop()!;
    for (const w of ws) w.terminate();
    await app.close();
  }
});

async function ate(condicao: () => boolean, limiteMs = 5000): Promise<void> {
  const inicio = Date.now();
  while (!condicao()) {
    if (Date.now() - inicio > limiteMs) throw new Error('tempo esgotado esperando a condição');
    await esperar(10);
  }
}

type FalaSistema = Extract<EventoServidor, { tipo: 'falaSistema' }>;

async function subir() {
  const relogio = new RelogioControlavel('2026-12-23T14:00');
  const app = await criarApp({ token: TOKEN, origens: [], arquivoBanco: ':memory:', relogio, eventos: new EventosJarvis() });
  const porta = await escutar(app);
  const aberto = { app, ws: [] as WebSocket[] };
  abertos.push(aberto);
  const api = async (metodo: string, caminho: string, corpo?: unknown) => {
    const r = await fetch(`http://127.0.0.1:${porta}/api${caminho}`, {
      method: metodo,
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    assert.ok(r.ok, `${metodo} ${caminho}: ${r.status}`);
    return r.json() as Promise<unknown>;
  };
  // Sem IA (sem chave = plano B de qualquer jeito) e sem saudação.
  await api('PATCH', '/config', { saudacao: false, usarIa: false });
  const ws = new WebSocket(`ws://127.0.0.1:${porta}/ws?token=${TOKEN}`);
  aberto.ws.push(ws);
  const recebidos: EventoServidor[] = [];
  ws.on('message', (d) => recebidos.push(JSON.parse(String(d)) as EventoServidor));
  await new Promise((r) => ws.once('open', r));
  const enviar = (m: unknown) => ws.send(JSON.stringify(m));
  const estados = () => recebidos.filter((e) => e.tipo === 'estado').map((e) => (e as { estado: EstadoJarvis }).estado);
  const falas = () => recebidos.filter((e): e is FalaSistema => e.tipo === 'falaSistema');
  const ouvinte = app.get(OuvirService).ouvinte!;
  /** Como se o microfone tivesse ouvido e transcrito a frase. */
  const ouvir = (texto: string) => ouvinte.ouviu(texto, acharAtivacao(texto));
  const maquina = app.get(OrquestradorConversa).maquina;
  await ate(() => maquina.estado === 'dormindo');
  return { app, api, relogio, enviar, estados, falas, ouvir, maquina, recebidos };
}

describe('conversa por voz pelo app', () => {
  it('"Jarvis, me lembra…" cria a tarefa, fala a resposta e volta a dormir', async () => {
    const c = await subir();
    c.ouvir('Jarvis, me lembra de ligar pro dentista amanhã às três da tarde.');
    await ate(() => c.falas().length === 1);
    const tarefas = (await c.api('GET', '/tarefas')) as Tarefa[];
    assert.equal(tarefas.length, 1);
    assert.match(tarefas[0]!.titulo, /dentista/i);
    assert.equal(tarefas[0]!.data, '2026-12-24');
    assert.equal(tarefas[0]!.hora, '15:00');
    assert.ok(c.recebidos.some((e) => e.tipo === 'transcricao' && /dentista/.test(e.pedido)));
    assert.deepEqual(c.estados().slice(-2), ['pensando', 'falando']);
    // A conversa ficou gravada como a de um pedido escrito.
    const conversa = (await c.api('GET', '/conversa')) as { autor: string }[];
    assert.deepEqual(conversa.map((m) => m.autor), ['usuario', 'jarvis']);
    c.enviar({ tipo: 'fimFala', fala: c.falas()[0]!.fala });
    await ate(() => c.maquina.estado === 'dormindo');
    assert.equal(c.estados().at(-1), 'dormindo');

    // "Jarvis, o que eu tenho amanhã?" (depois dos 250 ms)
    await esperar(300);
    c.ouvir('Jarvis, o que eu tenho amanhã?');
    await ate(() => c.falas().length === 2);
    assert.match(c.falas()[1]!.texto, /dentista/i);
  });

  it('só "Jarvis": "Sim, senhor?" e ouvindo; o pedido seguinte vale sem o nome', async () => {
    const c = await subir();
    c.ouvir('Jarvis.');
    await ate(() => c.falas().length === 1);
    assert.equal(c.falas()[0]!.texto, 'Sim, senhor?');
    assert.equal(c.maquina.estado, 'ouvindo');
    c.ouvir('o que eu tenho hoje?'); // ainda falando "Sim, senhor?": ignorado
    assert.equal(c.maquina.estado, 'ouvindo');
    c.enviar({ tipo: 'fimFala', fala: c.falas()[0]!.fala });
    await esperar(300);
    c.ouvir('o que eu tenho hoje?');
    await ate(() => c.falas().length === 2);
    assert.match(c.falas()[1]!.texto, /hoje/i);
  });

  it('fala sem o nome, dormindo, não vira nada', async () => {
    const c = await subir();
    c.ouvir('as chaves estão em cima da mesa');
    await esperar(100);
    assert.equal(c.maquina.estado, 'dormindo');
    assert.ok(!c.recebidos.some((e) => e.tipo === 'transcricao' || e.tipo === 'falaSistema'));
    assert.deepEqual(await c.api('GET', '/conversa'), []);
  });

  it('"ativar" da janela passa a ouvindo; "cancela" encerra sem gravar pedido', async () => {
    const c = await subir();
    c.enviar({ tipo: 'ativar' });
    await ate(() => c.maquina.estado === 'ouvindo');
    assert.equal(c.estados().at(-1), 'ouvindo');
    c.ouvir('cancela');
    assert.equal(c.maquina.estado, 'dormindo');
    assert.deepEqual(await c.api('GET', '/conversa'), []);
  });

  it('"ativar" durante a fala corta o áudio e passa a ouvindo', async () => {
    const c = await subir();
    c.ouvir('Jarvis, o que eu tenho hoje?');
    await ate(() => c.falas().length === 1);
    c.enviar({ tipo: 'ativar' });
    await ate(() => c.recebidos.some((e) => e.tipo === 'pararAudio'));
    await ate(() => c.maquina.estado === 'ouvindo');
    await esperar(300);
    assert.equal(c.maquina.microfoneAberto(), true);
  });

  it('"mudo" fecha o microfone até ser desfeito', async () => {
    const c = await subir();
    c.enviar({ tipo: 'mudo', valor: true });
    await ate(() => c.estados().at(-1) === 'mudo');
    c.ouvir('Jarvis, o que eu tenho hoje?');
    await esperar(100);
    assert.equal(c.falas().length, 0);
    c.enviar({ tipo: 'mudo', valor: false });
    await ate(() => c.estados().at(-1) === 'dormindo');
  });

  it('o lembrete que toca no meio da conversa espera ela terminar', async () => {
    const c = await subir();
    await c.api('POST', '/tarefas', { titulo: 'Tomar remédio', hora: '14:30' });
    c.enviar({ tipo: 'ativar' });
    await ate(() => c.maquina.estado === 'ouvindo');
    c.relogio.definir('2026-12-23T14:30');
    c.app.get(LembretesService).verificar();
    await esperar(150);
    assert.equal(c.falas().length, 0, 'não fala no meio da conversa');
    assert.ok(c.recebidos.some((e) => e.tipo === 'aviso'), 'o aviso na tela não espera');
    c.ouvir('deixa pra lá');
    await ate(() => c.falas().length === 1);
    assert.match(c.falas()[0]!.texto, /^Lembrete, senhor: Tomar remédio/);
  });
});
