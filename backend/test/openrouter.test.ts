// IA pela OpenRouter, sempre contra um servidor HTTP simulado aqui mesmo (nunca a OpenRouter de verdade).
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { IncomingHttpHeaders, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import type { Mensagem, RespostaConfig, RespostaConversa, ResultadoTesteChave, Tarefa } from '../../shared/tipos.js';
import { criarApp, escutar } from '../src/app.js';
import { FALA_FALHA } from '../src/assistente/assistente.service.js';
import { ChaveIa } from '../src/assistente/chave.js';
import { extrairJson } from '../src/assistente/extrairJson.js';
import { ClienteOpenRouter, ErroIa, OPCOES_IA_PADRAO } from '../src/assistente/openrouter.js';
import { montarPromptSistema } from '../src/assistente/promptSistema.js';
import { BANCO } from '../src/banco/banco.js';
import type { Banco } from '../src/banco/banco.js';
import { EventosJarvis } from '../src/eventos.js';
import { RelogioControlavel } from '../src/relogio.js';

const TOKEN = 'token-de-teste-ia-456';
const CHAVE = 'sk-or-v1-chave-falsa-de-teste-0123456789abcdef';
// Quarta-feira, 23/12/2026, 14:00 no fuso local.
const AGORA = '2026-12-23T14:00';

// ───────────────────────── servidor simulado ─────────────────────────

interface Recebido {
  metodo: string;
  caminho: string;
  cabecalhos: IncomingHttpHeaders;
  corpo: Record<string, unknown> | null;
}

interface Resposta {
  status?: number;
  corpo?: unknown;
  /** Texto cru (em vez de JSON). */
  texto?: string;
  atrasoMs?: number;
}

/** Corpo de sucesso da OpenRouter com o texto que o modelo escreveu. */
function conteudo(texto: string): Resposta {
  return { corpo: { id: 'gen-1', choices: [{ message: { role: 'assistant', content: texto } }] } };
}

function jsonDoModelo(fala: string, acoes: Record<string, unknown>[] = []): Resposta {
  return conteudo(JSON.stringify({ fala, acoes }));
}

function acao(tipo: string, campos: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    tipo,
    id: null,
    titulo: null,
    descricao: null,
    data: null,
    hora: null,
    prioridade: null,
    repeticao: null,
    lembreteMin: null,
    minutos: null,
    ...campos,
  };
}

const servidores: Server[] = [];
const abertos: INestApplication[] = [];

afterEach(async () => {
  while (abertos.length) await abertos.pop()!.close();
  while (servidores.length) {
    const s = servidores.pop()!;
    s.closeAllConnections();
    await new Promise((r) => s.close(r));
  }
});

async function simulador() {
  const fila: Resposta[] = [];
  const recebidos: Recebido[] = [];
  const servidor = createServer((req, res) => {
    let bruto = '';
    req.on('data', (p: Buffer) => (bruto += p.toString()));
    req.on('end', () => {
      recebidos.push({
        metodo: req.method ?? '',
        caminho: req.url ?? '',
        cabecalhos: req.headers,
        corpo: bruto ? (JSON.parse(bruto) as Record<string, unknown>) : null,
      });
      const r = fila.shift() ?? { status: 500, corpo: { error: { message: 'sem resposta programada' } } };
      const enviar = () => {
        if (res.destroyed) return;
        res.writeHead(r.status ?? 200, { 'content-type': 'application/json' });
        res.end(r.texto ?? JSON.stringify(r.corpo ?? {}));
      };
      if (r.atrasoMs) setTimeout(enviar, r.atrasoMs);
      else enviar();
    });
  });
  servidores.push(servidor);
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
  const { port } = servidor.address() as AddressInfo;
  const pedidosChat = () => recebidos.filter((r) => r.caminho === '/api/v1/chat/completions');
  return { url: `http://127.0.0.1:${port}/api/v1`, fila, recebidos, pedidosChat };
}

async function subir({ chave = CHAVE as string | null, tempoLimiteMs = 2_000, url = '', modeloFixo = null as string | null } = {}) {
  const sim = await simulador();
  const eventos = new EventosJarvis();
  const avisos: string[] = [];
  const respostas: { texto: string; fonte: string }[] = [];
  eventos.on('aviso', (t) => avisos.push(t));
  eventos.on('resposta', (r) => respostas.push(r));
  const relogio = new RelogioControlavel(AGORA);
  const app = await criarApp({
    token: TOKEN,
    origens: [],
    arquivoBanco: ':memory:',
    relogio,
    eventos,
    ia: { url: url || sim.url, tempoLimiteMs, modeloFixo },
  });
  abertos.push(app);
  const porta = await escutar(app);
  if (chave) app.get(ChaveIa).definir(chave);

  async function bruto(metodo: string, caminho: string, corpo?: unknown) {
    const r = await fetch(`http://127.0.0.1:${porta}/api${caminho}`, {
      method: metodo,
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return { status: r.status, corpo: (await r.json()) as unknown };
  }
  async function api<T>(metodo: string, caminho: string, corpo?: unknown): Promise<T> {
    const r = await bruto(metodo, caminho, corpo);
    assert.ok(r.status < 300, `${metodo} ${caminho} falhou: ${JSON.stringify(r.corpo)}`);
    return r.corpo as T;
  }
  const pedir = async (texto: string) => (await api<RespostaConversa>('POST', '/conversa', { texto })).resposta;
  const uso = async () => (await api<RespostaConfig>('GET', '/config')).usoIa.hoje;
  return { app, sim, api, bruto, pedir, uso, avisos, respostas, relogio };
}

// ───────────────────────── testes ─────────────────────────

describe('IA (OpenRouter simulada)', () => {
  it('modelo do backend/.env (dev): usado no lugar do de Ajustes', async () => {
    const { sim, pedir } = await subir({ modeloFixo: 'meta-llama/llama-3.3-70b-instruct:free' });
    sim.fila.push(jsonDoModelo('Certo, senhor.'));
    const r = await pedir('oi');
    assert.equal(r.fonte, 'ia');
    assert.equal(sim.pedidosChat()[0]!.corpo!.model, 'meta-llama/llama-3.3-70b-instruct:free');
  });

  it('modelo pago no backend/.env (dev): recusado, nenhum pedido sai e o plano B responde', async () => {
    const { sim, pedir } = await subir({ modeloFixo: 'openai/gpt-4o' });
    const r = await pedir('lista minhas tarefas');
    assert.equal(r.fonte, 'local');
    assert.equal(sim.pedidosChat().length, 0);
  });

  it('sucesso: fala da IA, ações executadas, fonte ia e um pedido só', async () => {
    const { sim, api, pedir, uso, avisos, respostas } = await subir();
    sim.fila.push(
      jsonDoModelo('Anotado, senhor. Dentista amanhã às 15:00.', [
        acao('criar', { titulo: 'Ligar para o dentista', data: '2026-12-24', hora: '15:00', lembreteMin: 0 }),
      ]),
    );
    const r = await pedir('marca o dentista amanhã às três da tarde');
    assert.equal(r.fonte, 'ia');
    assert.equal(r.texto, 'Anotado, senhor. Dentista amanhã às 15:00.');
    assert.deepEqual(respostas, [{ texto: r.texto, fonte: 'ia' }]);
    assert.deepEqual(avisos, []);

    const tarefas = await api<Tarefa[]>('GET', '/tarefas');
    assert.equal(tarefas.length, 1);
    assert.equal(tarefas[0]!.titulo, 'Ligar para o dentista');
    assert.equal(tarefas[0]!.data, '2026-12-24');
    assert.equal(tarefas[0]!.hora, '15:00');

    assert.equal(sim.pedidosChat().length, 1);
    const enviado = sim.pedidosChat()[0]!;
    assert.equal(enviado.metodo, 'POST');
    assert.equal(enviado.cabecalhos.authorization, `Bearer ${CHAVE}`);
    assert.equal(enviado.corpo!.model, 'openrouter/free');
    assert.equal((enviado.corpo!.response_format as { type: string }).type, 'json_schema');
    const mensagens = enviado.corpo!.messages as { role: string; content: string }[];
    assert.equal(mensagens[0]!.role, 'system');
    assert.match(mensagens[0]!.content, /2026-12-23 quarta-feira \(hoje\)/);
    assert.match(mensagens[0]!.content, /2026-12-24 quinta-feira \(amanhã\)/);
    assert.match(mensagens[0]!.content, /2027-01-06 quarta-feira/, 'lista os próximos 14 dias');
    assert.match(mensagens[0]!.content, /"senhor"/);
    assert.match(mensagens[0]!.content, /no eskele/);
    assert.deepEqual(mensagens.at(-1), { role: 'user', content: 'marca o dentista amanhã às três da tarde' });
    assert.equal(mensagens.length, 2, 'sem histórico anterior');
    assert.equal(await uso(), 1);
  });

  it('manda as tarefas no contexto e as últimas 6 mensagens dos últimos 10 minutos', async () => {
    const { sim, api, pedir, relogio } = await subir();
    const t = await api<Tarefa>('POST', '/tarefas', { titulo: 'Estudar NoSQL', data: '2026-12-23' });
    // Mensagem antiga (mais de 10 minutos): não vai.
    sim.fila.push(jsonDoModelo('Antiga.'));
    await pedir('pedido antigo');
    relogio.avancarMinutos(11);
    for (let i = 1; i <= 4; i++) {
      sim.fila.push(jsonDoModelo(`Resposta ${i}.`));
      await pedir(`pedido ${i}`);
    }
    sim.fila.push(jsonDoModelo('Concluída, senhor.', [acao('concluir', { id: t.id })]));
    const r = await pedir('terminei o NoSQL');
    assert.equal(r.fonte, 'ia');

    const ultimo = sim.pedidosChat().at(-1)!;
    const mensagens = ultimo.corpo!.messages as { role: string; content: string }[];
    assert.match(mensagens[0]!.content, new RegExp(`"id":${t.id},"titulo":"Estudar NoSQL"`));
    assert.deepEqual(
      mensagens.slice(1).map((m) => `${m.role}:${m.content}`),
      [
        'user:pedido 2',
        'assistant:Resposta 2.',
        'user:pedido 3',
        'assistant:Resposta 3.',
        'user:pedido 4',
        'assistant:Resposta 4.',
        'user:terminei o NoSQL',
      ],
    );
    assert.equal((await api<Tarefa[]>('GET', '/tarefas'))[0]!.status, 'concluida');

    // Concluídas hoje vão na sua própria lista.
    const prompt = montarPromptSistema({
      agora: relogio.agora(),
      tratamento: 'senhor',
      tarefas: await api<Tarefa[]>('GET', '/tarefas'),
    });
    assert.match(prompt, /Concluídas hoje:\n\{"id":/);
  });

  it('JSON sujo: bloco de código, texto em volta e <think>…</think>', async () => {
    const objeto = { fala: 'Pronto.', acoes: [] };
    const json = JSON.stringify(objeto);
    assert.deepEqual(extrairJson(json), objeto);
    assert.deepEqual(extrairJson('```json\n' + json + '\n```'), objeto);
    assert.deepEqual(extrairJson('Claro! Aqui está:\n```\n' + json + '\n```\nAlgo mais?'), objeto);
    assert.deepEqual(extrairJson(`Segue a resposta: ${json} Espero ter ajudado {sem json}`), objeto);
    assert.deepEqual(extrairJson(`<think>O usuário quer {algo}. Vou responder {"fala": "errado"}</think>\n${json}`), objeto);
    assert.deepEqual(extrairJson('{"fala": "chave } dentro de \\"texto\\"", "acoes": []}'), {
      fala: 'chave } dentro de "texto"',
      acoes: [],
    });
    assert.equal(extrairJson('não sei responder'), undefined);

    // De ponta a ponta, com pensamento e bloco de código.
    const { sim, api, pedir } = await subir();
    sim.fila.push(
      conteudo(
        '<think>Ele quer beber água às 16h. {rascunho}</think>\nAqui está:\n```json\n' +
          JSON.stringify({ fala: 'Anotado.', acoes: [acao('criar', { titulo: 'Beber água', hora: '16:00' })] }) +
          '\n```',
      ),
    );
    const r = await pedir('me lembra de beber água às 16h');
    assert.equal(r.fonte, 'ia');
    assert.equal(r.texto, 'Anotado.');
    assert.equal((await api<Tarefa[]>('GET', '/tarefas'))[0]!.titulo, 'Beber água');
  });

  it('ação que falha: a fala vira "Não consegui fazer isso" com o motivo', async () => {
    const { sim, api, pedir } = await subir();
    sim.fila.push(jsonDoModelo('Concluída, senhor.', [acao('concluir', { id: 999 })]));
    let r = await pedir('terminei aquilo');
    assert.equal(r.fonte, 'ia');
    assert.equal(r.texto, `${FALA_FALHA}: não achei a tarefa 999.`);

    // Data inexistente: regra da API.
    sim.fila.push(jsonDoModelo('Anotado.', [acao('criar', { titulo: 'Festa', data: '2027-02-31' })]));
    r = await pedir('festa dia 31 de fevereiro');
    assert.match(r.texto, new RegExp(`^${FALA_FALHA}: `));
    assert.doesNotMatch(r.texto, /Anotado/);

    // Campo com tipo errado: nenhuma ação é executada, nem a primeira (que estava certa).
    sim.fila.push(
      jsonDoModelo('Feito.', [acao('criar', { titulo: 'Uma' }), acao('criar', { titulo: 'Duas', prioridade: 'urgentíssima' })]),
    );
    r = await pedir('cria duas');
    assert.match(r.texto, /^Não consegui fazer isso: a ação 2 da IA veio com "prioridade" inválido/);
    assert.equal((await api<Tarefa[]>('GET', '/tarefas')).length, 0);
  });

  for (const status of [400, 404]) {
    it(`${status} com json_schema: repete uma vez sem e lembra (próximos comandos gastam um pedido só)`, async () => {
      const { sim, pedir, uso } = await subir();
      sim.fila.push({ status, corpo: { error: { code: status, message: 'response_format not supported' } } });
      sim.fila.push(jsonDoModelo('Olá, senhor.'));
      const r = await pedir('oi');
      assert.equal(r.fonte, 'ia');
      assert.equal(r.texto, 'Olá, senhor.');
      const [primeiro, segundo] = sim.pedidosChat();
      assert.ok(primeiro!.corpo!.response_format, 'primeiro com schema');
      assert.equal(segundo!.corpo!.response_format, undefined, 'segundo sem schema');
      assert.equal(await uso(), 2, 'dois pedidos só nesta primeira vez');

      sim.fila.push(jsonDoModelo('De novo.'));
      await pedir('oi de novo');
      assert.equal(sim.pedidosChat().length, 3, 'o próximo comando gasta um pedido');
      assert.equal(sim.pedidosChat()[2]!.corpo!.response_format, undefined);
      assert.equal(await uso(), 3);
    });
  }

  it('401: plano B (interpretador local) e aviso na tela, sem falar do erro', async () => {
    const { sim, pedir, avisos } = await subir();
    sim.fila.push({ status: 401, corpo: { error: { code: 401, message: 'No auth credentials found' } } });
    const r = await pedir('me lembra de beber água às 16h');
    assert.equal(r.fonte, 'local');
    assert.equal(r.texto, 'Anotado, senhor: beber água, hoje às 16:00.');
    assert.equal(avisos.length, 1);
    assert.match(avisos[0]!, /^Respondi sem IA: a OpenRouter recusou a chave \(erro 401\)/);
    assert.equal(sim.pedidosChat().length, 1, '401 não repete');
  });

  it('429 por minuto: espera 60 s (plano B nesse intervalo)', async () => {
    const { sim, pedir, avisos, relogio } = await subir();
    sim.fila.push({ status: 429, corpo: { error: { code: 429, message: 'Rate limit exceeded: free-models-per-min.' } } });
    let r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.match(avisos.at(-1)!, /por minuto/);

    relogio.avancarMinutos(0.5);
    r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.equal(sim.pedidosChat().length, 1, 'não tenta de novo antes de 60 s');
    assert.equal(avisos.length, 2);

    relogio.avancarMinutos(0.6);
    sim.fila.push(jsonDoModelo('Nada marcado para hoje, senhor.'));
    r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'ia');
    assert.equal(sim.pedidosChat().length, 2);
  });

  it('429 per-day: não tenta de novo até a meia-noite UTC', async () => {
    const { sim, pedir, avisos, relogio, uso } = await subir();
    sim.fila.push({
      status: 429,
      corpo: { error: { code: 429, message: 'Rate limit exceeded: free-models-per-day. Add 10 credits to unlock 1000.' } },
    });
    let r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.match(avisos.at(-1)!, /acabaram os pedidos grátis de hoje/);

    // Um minuto antes da meia-noite UTC: ainda bloqueado.
    relogio.definir(new Date(Date.UTC(2026, 11, 23, 23, 59)));
    r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.equal(sim.pedidosChat().length, 1);

    // Passou da meia-noite UTC: volta a tentar, e o contador zerou.
    relogio.definir(new Date(Date.UTC(2026, 11, 24, 0, 1)));
    assert.equal(await uso(), 0);
    sim.fila.push(jsonDoModelo('Bom dia, senhor.'));
    r = await pedir('bom dia');
    assert.equal(r.fonte, 'ia');
    assert.equal(sim.pedidosChat().length, 2);
    assert.equal(await uso(), 1);
  });

  it('tempo esgotado: plano B e aviso (o limite padrão é 25 s)', async () => {
    assert.equal(OPCOES_IA_PADRAO.tempoLimiteMs, 25_000);
    assert.equal(OPCOES_IA_PADRAO.url, 'https://openrouter.ai/api/v1');
    const { sim, pedir, avisos } = await subir({ tempoLimiteMs: 150 });
    sim.fila.push({ ...jsonDoModelo('Tarde demais.'), atrasoMs: 1_000 });
    const inicio = Date.now();
    const r = await pedir('me lembra de beber água às 16h');
    assert.ok(Date.now() - inicio < 900, 'não espera a resposta atrasada');
    assert.equal(r.fonte, 'local');
    assert.match(avisos.at(-1)!, /^Respondi sem IA: a IA demorou mais de/);
  });

  it('sem rede e resposta inválida: plano B e aviso', async () => {
    // Porta fechada: o servidor simulado é encerrado antes do pedido.
    const fechado = await simulador();
    const s = servidores.pop()!;
    await new Promise((r) => s.close(r));
    const a = await subir({ url: fechado.url });
    let r = await a.pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.match(a.avisos.at(-1)!, /sem conexão com a OpenRouter/);

    const { sim, pedir, avisos } = await subir();
    sim.fila.push(conteudo('Desculpe, não posso ajudar com isso.'));
    r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.match(avisos.at(-1)!, /resposta que não entendi/);
    sim.fila.push(conteudo('{"acoes": []}'));
    r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.match(avisos.at(-1)!, /fora do formato/);
  });

  it('sem chave ou com a IA desligada: interpretador local, sem gastar pedido', async () => {
    const { sim, api, pedir, avisos, uso } = await subir({ chave: null });
    assert.equal((await api<RespostaConfig>('GET', '/config')).temChave, false);
    let r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.match(avisos.at(-1)!, /falta a chave/);

    await api('PATCH', '/config', { usarIa: false });
    r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.equal(avisos.length, 1, 'IA desligada pela pessoa: sem aviso');
    assert.equal(sim.pedidosChat().length, 0);
    assert.equal(await uso(), 0);
  });

  it('modelo que não é grátis é recusado (nos ajustes e no cliente)', async () => {
    const { app, sim, bruto, api } = await subir();
    for (const modelo of ['openai/gpt-4o', 'anthropic/claude-3.5-sonnet', 'free', 'openrouter/auto', 'x/y:freeze']) {
      const r = await bruto('PATCH', '/config', { modelo });
      assert.equal(r.status, 400, modelo);
    }
    const ok = await api<RespostaConfig>('PATCH', '/config', { modelo: 'meta-llama/llama-3.3-70b-instruct:free' });
    assert.equal(ok.modelo, 'meta-llama/llama-3.3-70b-instruct:free');

    // Mesmo que um modelo pago chegue ao cliente, ele não envia nada.
    const cliente = app.get(ClienteOpenRouter);
    await assert.rejects(
      cliente.conversar(CHAVE, 'openai/gpt-4o', [{ role: 'user', content: 'oi' }]),
      (e: unknown) => e instanceof ErroIa && e.tipo === 'modelo',
    );
    assert.equal(sim.pedidosChat().length, 0);

    // Modelo pago gravado por fora no banco: vale o padrão grátis.
    const banco = app.get<Banco>(BANCO);
    banco.db.prepare("UPDATE config SET valor = ? WHERE chave = 'modelo'").run(JSON.stringify('openai/gpt-4o'));
    assert.equal((await api<RespostaConfig>('GET', '/config')).modelo, 'openrouter/free');
  });

  it('cada comando gasta um pedido e o contador aparece em /api/config', async () => {
    const { sim, pedir, api, uso } = await subir();
    for (let i = 1; i <= 3; i++) {
      sim.fila.push(jsonDoModelo(`Resposta ${i}.`));
      await pedir(`pedido ${i}`);
      assert.equal(await uso(), i);
    }
    assert.equal(sim.pedidosChat().length, 3);
    const config = await api<RespostaConfig>('GET', '/config');
    assert.deepEqual(config.usoIa, { hoje: 3, limite: 50 });
    assert.equal(config.temChave, true);
    // Chaves internas da IA não aparecem nos ajustes nem podem ser mudadas pela API.
    assert.equal(Object.keys(config).some((k) => k.startsWith('ia.')), false);
  });

  it('chegou a 50 pedidos no dia: não envia o 51º', async () => {
    const { sim, pedir, avisos, app } = await subir();
    const banco = app.get<Banco>(BANCO);
    banco.db
      .prepare("INSERT INTO config (chave, valor) VALUES ('ia.uso', ?)")
      .run(JSON.stringify({ dia: new Date(AGORA).toISOString().slice(0, 10), pedidos: 50 }));
    const r = await pedir('o que tenho hoje?');
    assert.equal(r.fonte, 'local');
    assert.match(avisos.at(-1)!, /acabaram os pedidos grátis/);
    assert.equal(sim.pedidosChat().length, 0);
  });

  it('testar-chave consulta GET /key sem gastar pedido', async () => {
    const { sim, api, uso } = await subir();
    sim.fila.push({ corpo: { data: { label: 'sk-or-v1-abc...xyz', usage: 0, limit: null, is_free_tier: true } } });
    let r = await api<ResultadoTesteChave>('POST', '/config/testar-chave');
    assert.equal(r.ok, true);
    assert.match(r.mensagem, /Chave aceita/);
    assert.doesNotMatch(r.mensagem, /sk-or/, 'nem o rótulo (que mostra parte da chave) vai para a tela');
    const consulta = sim.recebidos.at(-1)!;
    assert.equal(consulta.metodo, 'GET');
    assert.equal(consulta.caminho, '/api/v1/key');
    assert.equal(consulta.cabecalhos.authorization, `Bearer ${CHAVE}`);

    sim.fila.push({ status: 401, corpo: { error: { code: 401, message: 'User not found.' } } });
    r = await api<ResultadoTesteChave>('POST', '/config/testar-chave');
    assert.equal(r.ok, false);
    assert.match(r.mensagem, /recusou a chave/);
    assert.equal(await uso(), 0);
  });

  it('a chave não vai para o banco, para o histórico, para as respostas da API nem para o log', async () => {
    const registros: string[] = [];
    const originais = { log: console.log, error: console.error, warn: console.warn, info: console.info };
    for (const nome of Object.keys(originais) as (keyof typeof originais)[]) {
      console[nome] = (...args: unknown[]) => registros.push(args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' '));
    }
    try {
      const { app, sim, api, bruto, pedir } = await subir();
      sim.fila.push(jsonDoModelo('Certo.'));
      await pedir('oi');
      sim.fila.push({ status: 401, corpo: { error: { message: 'bad key' } } });
      await pedir('oi');
      sim.fila.push({ status: 500, texto: 'erro interno' });
      await pedir('oi');
      sim.fila.push({ corpo: { data: {} } });
      await api('POST', '/config/testar-chave');

      const banco = app.get<Banco>(BANCO);
      const tudo = JSON.stringify([
        banco.db.prepare('SELECT * FROM config').all(),
        banco.db.prepare('SELECT * FROM mensagens').all(),
        banco.db.prepare('SELECT * FROM tarefas').all(),
      ]);
      assert.equal(tudo.includes(CHAVE), false, 'banco');
      const respostasApi = JSON.stringify([
        (await bruto('GET', '/config')).corpo,
        (await bruto('GET', '/conversa')).corpo,
      ]);
      assert.equal(respostasApi.includes(CHAVE), false, 'API');
      assert.equal(JSON.stringify(app.get(ChaveIa)), '"[chave oculta]"');
    } finally {
      Object.assign(console, originais);
    }
    assert.equal(registros.join('\n').includes(CHAVE), false, 'log');
  });

  it('histórico gravado marca a fonte de cada resposta', async () => {
    const { sim, api, pedir } = await subir();
    sim.fila.push(jsonDoModelo('Pela IA.'));
    await pedir('um');
    sim.fila.push({ status: 503, corpo: { error: { message: 'indisponível' } } });
    await pedir('o que tenho hoje?');
    const historico = await api<Mensagem[]>('GET', '/conversa');
    assert.deepEqual(
      historico.filter((m) => m.autor === 'jarvis').map((m) => m.fonte),
      ['ia', 'local'],
    );
  });
});
