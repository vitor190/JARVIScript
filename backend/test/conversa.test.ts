import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { INestApplication } from '@nestjs/common';
import { novaAcao } from '../../shared/interpretador/interpretar.js';
import type { Mensagem, RespostaConversa, Tarefa } from '../../shared/tipos.js';
import { criarApp, escutar } from '../src/app.js';
import { AssistenteService, FALA_FALHA } from '../src/assistente/assistente.service.js';
import { EventosJarvis } from '../src/eventos.js';
import { LembretesService } from '../src/lembretes/lembretes.service.js';
import { RelogioControlavel } from '../src/relogio.js';

const TOKEN = 'token-de-teste-conversa-789';
// Quarta-feira, 23/12/2026, 14:00 no fuso local.
const AGORA = '2026-12-23T14:00';

const abertos: INestApplication[] = [];

afterEach(async () => {
  while (abertos.length) await abertos.pop()!.close();
});

async function subir() {
  const eventos = new EventosJarvis();
  const respostas: { texto: string; fonte: string }[] = [];
  eventos.on('resposta', (r) => respostas.push(r));
  const relogio = new RelogioControlavel(AGORA);
  const app = await criarApp({ token: TOKEN, origens: [], arquivoBanco: ':memory:', relogio, eventos });
  abertos.push(app);
  const porta = await escutar(app);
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
  const pedir = async (texto: string) => (await api<RespostaConversa>('POST', '/conversa', { texto })).resposta.texto;
  return { app, api, bruto, pedir, respostas, relogio };
}

describe('/api/conversa', () => {
  it('pedido escrito cria a tarefa, grava o histórico e avisa a tela com fonte local', async () => {
    const { api, respostas } = await subir();
    const r = await api<RespostaConversa>('POST', '/conversa', { texto: 'me lembra de beber água às 16h' });
    assert.equal(r.pedido.autor, 'usuario');
    assert.equal(r.pedido.texto, 'me lembra de beber água às 16h');
    assert.equal(r.pedido.fonte, null);
    assert.equal(r.resposta.autor, 'jarvis');
    assert.equal(r.resposta.fonte, 'local');
    assert.equal(r.resposta.texto, 'Anotado, senhor: beber água, hoje às 16:00.');
    assert.equal(r.resposta.em, '2026-12-23T14:00:00');

    const tarefas = await api<Tarefa[]>('GET', '/tarefas');
    assert.equal(tarefas.length, 1);
    assert.equal(tarefas[0]!.titulo, 'Beber água');
    assert.equal(tarefas[0]!.data, '2026-12-23');
    assert.equal(tarefas[0]!.hora, '16:00');
    assert.equal(tarefas[0]!.lembreteMin, 0, 'regra da API: com hora e sem falar de lembrete, avisa na hora');

    assert.deepEqual(respostas, [{ texto: 'Anotado, senhor: beber água, hoje às 16:00.', fonte: 'local' }]);

    const historico = await api<Mensagem[]>('GET', '/conversa');
    assert.deepEqual(
      historico.map((m) => [m.autor, m.texto]),
      [
        ['usuario', 'me lembra de beber água às 16h'],
        ['jarvis', 'Anotado, senhor: beber água, hoje às 16:00.'],
      ],
    );
  });

  it('o que tenho hoje? resume o dia', async () => {
    const { api, pedir } = await subir();
    await api('POST', '/tarefas', { titulo: 'Entregar relatório', hora: '15:30' });
    await api('POST', '/tarefas', { titulo: 'Estudar NoSQL', data: '2026-12-23' });
    assert.equal(
      await pedir('o que tenho hoje?'),
      'Para hoje, senhor, há duas tarefas: às 15:30, entregar relatório; e estudar NoSQL.',
    );
  });

  it('usa o tratamento dos ajustes', async () => {
    const { api, pedir } = await subir();
    await api('PATCH', '/config', { tratamento: 'chefe' });
    assert.equal(await pedir('que horas são?'), 'Agora são 14:00, chefe.');
  });

  it('o que o interpretador não entende recebe uma resposta honesta, sem ação', async () => {
    const { api, pedir } = await subir();
    assert.match(await pedir('qual a capital da França?'), /não sei responder sem a IA/);
    assert.deepEqual(await api('GET', '/tarefas'), []);
  });

  it('concluir, mudar, adiar, apagar e desfazer pela conversa', async () => {
    const { api, app, pedir, relogio } = await subir();
    const dentista = await api<Tarefa>('POST', '/tarefas', { titulo: 'Ligar pro dentista', data: '2026-12-24', hora: '15:00' });
    const bolo = await api<Tarefa>('POST', '/tarefas', { titulo: 'Tirar o bolo do forno', hora: '14:05' });

    // O lembrete do bolo toca; "adia 15 minutos" vale para ele.
    relogio.definir('2026-12-23T14:05');
    app.get(LembretesService).verificar();
    assert.match(await pedir('adia 15 minutos'), /Lembro de novo de tirar o bolo do forno às 14:20/);
    assert.equal((await api<Tarefa>('GET', `/tarefas/${bolo.id}`)).lembrarEm, '2026-12-23T14:20');

    assert.match(await pedir('muda o dentista para sexta às 10h'), /passou para sexta-feira, dia 25 às 10:00/);
    const mudado = await api<Tarefa>('GET', `/tarefas/${dentista.id}`);
    assert.deepEqual([mudado.data, mudado.hora], ['2026-12-25', '10:00']);

    assert.match(await pedir('marca a tarefa tirar o bolo como concluída'), /está concluída/);
    assert.equal((await api<Tarefa>('GET', `/tarefas/${bolo.id}`)).status, 'concluida');

    assert.match(await pedir('apaga a tarefa do dentixta'), /Apaguei ligar pro dentista/);
    assert.equal((await api<Tarefa[]>('GET', '/tarefas')).some((t) => t.id === dentista.id), false);
    assert.match(await pedir('desfaz'), /recuperei/);
    assert.equal((await api<Tarefa[]>('GET', '/tarefas')).some((t) => t.id === dentista.id), true);
  });

  it('nunca mente: ação que falha vira "Não consegui fazer isso" com o motivo', async () => {
    const { api, pedir } = await subir();
    const t = await api<Tarefa>('POST', '/tarefas', { titulo: 'Entregar relatório', data: '2026-12-23' });
    await api('POST', `/tarefas/${t.id}/concluir`);
    // Só existe a concluída: o interpretador tenta concluir de novo e a regra recusa.
    const fala = await pedir('marca entregar relatório como concluída');
    assert.equal(fala, `${FALA_FALHA}: a tarefa "Entregar relatório" já está concluída.`);

    // Desfazer sem nada apagado.
    assert.equal(await pedir('desfaz'), `${FALA_FALHA}: não há tarefa excluída para recuperar.`);

    // Título longo demais (regra de 5.1).
    const longo = `me lembra de ${'a'.repeat(210)} amanhã`;
    assert.match(await pedir(longo), new RegExp(`^${FALA_FALHA}: o título pode ter no máximo 200 caracteres`));
    assert.equal((await api<Tarefa[]>('GET', '/tarefas')).length, 1, 'nada foi criado');
  });

  it('executar: para na primeira ação que falha e diz o motivo', async () => {
    const { app } = await subir();
    const assistente = app.get(AssistenteService);
    const fala = assistente.executar({
      fala: 'Feito, senhor.',
      acoes: [novaAcao('criar', { titulo: 'Primeira' }), novaAcao('excluir', { id: 999 }), novaAcao('criar', { titulo: 'Nunca' })],
    });
    assert.equal(fala, `${FALA_FALHA}: não achei a tarefa 999.`);
    assert.equal(assistente.executar({ fala: 'Ok.', acoes: [novaAcao('concluir')] }), `${FALA_FALHA}: a ação "concluir" veio sem dizer qual tarefa.`);
    assert.equal(assistente.executar({ fala: 'Ok.', acoes: [novaAcao('criar', { titulo: 'Data ruim', data: '2026-02-31' })] }), `${FALA_FALHA}: a data 31/02/2026 não existe no calendário.`);
    assert.equal(assistente.executar({ fala: 'Feito.', acoes: [] }), 'Feito.');
  });

  it('valida o pedido', async () => {
    const { bruto } = await subir();
    assert.equal((await bruto('POST', '/conversa', { texto: '   ' })).status, 400);
    assert.equal((await bruto('POST', '/conversa', { texto: 'x'.repeat(501) })).status, 400);
    assert.equal((await bruto('POST', '/conversa', { texto: 'oi', outro: 1 })).status, 400);
    assert.equal((await bruto('POST', '/conversa', ['oi'])).status, 400);
  });

  it('DELETE limpa a conversa', async () => {
    const { api, pedir } = await subir();
    await pedir('que horas são?');
    await pedir('que dia é hoje?');
    assert.equal((await api<Mensagem[]>('GET', '/conversa')).length, 4);
    assert.deepEqual(await api('DELETE', '/conversa'), { apagadas: 4 });
    assert.deepEqual(await api('GET', '/conversa'), []);
  });

  it('exige o token', async () => {
    const { app } = await subir();
    const porta = (app.getHttpServer().address() as { port: number }).port;
    const r = await fetch(`http://127.0.0.1:${porta}/api/conversa`);
    assert.equal(r.status, 401);
  });
});
