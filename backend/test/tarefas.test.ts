import { after, afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Tarefa } from '../../shared/tipos.js';
import { criarApp, escutar } from '../src/app.js';
import { BANCO } from '../src/banco/banco.js';
import type { Banco } from '../src/banco/banco.js';
import { EventosJarvis } from '../src/eventos.js';
import { RelogioControlavel } from '../src/relogio.js';
import { calcularLembrarEm, dataParaHoraSemData, proximaOcorrencia } from '../src/tarefas/regras.js';

const TOKEN = 'token-de-teste-tarefas-123';
// Quarta-feira, 23/12/2026, 14:00 no fuso local.
const AGORA = '2026-12-23T14:00';

interface Resposta<T = unknown> {
  status: number;
  corpo: T;
}

/** Sobe o app num banco e devolve uma função para chamar a API. */
async function subir(arquivoBanco = ':memory:', relogio = new RelogioControlavel(AGORA)) {
  const eventos = new EventosJarvis();
  const app = await criarApp({ token: TOKEN, origens: [], arquivoBanco, relogio, eventos });
  const porta = await escutar(app);
  async function api<T = Tarefa>(metodo: string, caminho: string, corpo?: unknown): Promise<Resposta<T>> {
    const r = await fetch(`http://127.0.0.1:${porta}/api${caminho}`, {
      method: metodo,
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const texto = await r.text();
    return { status: r.status, corpo: (texto ? JSON.parse(texto) : null) as T };
  }
  return { app, api, relogio, eventos };
}

describe('regras puras', () => {
  it('hora sem data: hoje se ainda não passou, senão amanhã', () => {
    assert.equal(dataParaHoraSemData('15:00', AGORA), '2026-12-23');
    assert.equal(dataParaHoraSemData('14:00', AGORA), '2026-12-23');
    assert.equal(dataParaHoraSemData('13:59', AGORA), '2026-12-24');
    assert.equal(dataParaHoraSemData('08:00', '2026-12-31T20:00'), '2027-01-01');
  });

  it('lembrete: sem data ou sem antecedência não toca; sem hora toca às 09:00', () => {
    assert.equal(calcularLembrarEm({ data: null, hora: null, lembreteMin: 0 }, AGORA), null);
    assert.equal(calcularLembrarEm({ data: '2026-12-24', hora: '10:00', lembreteMin: null }, AGORA), null);
    assert.equal(calcularLembrarEm({ data: '2026-12-24', hora: null, lembreteMin: 30 }, AGORA), '2026-12-24T09:00');
    assert.equal(calcularLembrarEm({ data: '2026-12-24', hora: '10:00', lembreteMin: 30 }, AGORA), '2026-12-24T09:30');
  });

  it('antecedência já passada mas compromisso futuro: avisa na hora do compromisso', () => {
    assert.equal(calcularLembrarEm({ data: '2026-12-23', hora: '14:20', lembreteMin: 60 }, AGORA), '2026-12-23T14:20');
    // compromisso também passado: fica a conta normal
    assert.equal(calcularLembrarEm({ data: '2026-12-23', hora: '13:00', lembreteMin: 10 }, AGORA), '2026-12-23T12:50');
  });

  it('próxima ocorrência pula as que ficaram no passado', () => {
    const base = { hora: '09:00', diaMensal: null };
    assert.equal(proximaOcorrencia({ ...base, data: '2026-12-18', repeticao: 'diaria' }, AGORA), '2026-12-24');
    assert.equal(proximaOcorrencia({ ...base, data: '2026-12-18', hora: '18:00', repeticao: 'diaria' }, AGORA), '2026-12-23');
    assert.equal(proximaOcorrencia({ ...base, data: '2026-12-01', repeticao: 'semanal' }, AGORA), '2026-12-29');
    assert.equal(proximaOcorrencia({ ...base, data: '2026-12-24', repeticao: 'nenhuma' }, AGORA), null);
  });
});

describe('API de tarefas', () => {
  let ctx: Awaited<ReturnType<typeof subir>>;

  beforeEach(async () => {
    ctx = await subir();
  });
  afterEach(async () => {
    await ctx.app.close();
  });

  it('cria uma tarefa com valores padrão e a devolve completa', async () => {
    const r = await ctx.api('POST', '/tarefas', { titulo: '  Comprar pão  ' });
    assert.equal(r.status, 201);
    assert.deepEqual(r.corpo, {
      id: 1,
      titulo: 'Comprar pão',
      descricao: '',
      data: null,
      hora: null,
      prioridade: 'normal',
      repeticao: 'nenhuma',
      lembreteMin: null,
      lembrarEm: null,
      lembradoEm: null,
      status: 'pendente',
      criadaEm: '2026-12-23T14:00:00',
      concluidaEm: null,
    });
  });

  it('hora sem data vira hoje (se ainda não passou) ou amanhã', async () => {
    const hoje = await ctx.api('POST', '/tarefas', { titulo: 'Reunião', hora: '16:00' });
    assert.equal(hoje.corpo.data, '2026-12-23');
    const amanha = await ctx.api('POST', '/tarefas', { titulo: 'Academia', hora: '07:00' });
    assert.equal(amanha.corpo.data, '2026-12-24');
  });

  it('tarefa nova com hora e sem lembrete → lembreteMin = 0; sem hora → null', async () => {
    const comHora = await ctx.api('POST', '/tarefas', { titulo: 'Dentista', data: '2026-12-24', hora: '15:00' });
    assert.equal(comHora.corpo.lembreteMin, 0);
    assert.equal(comHora.corpo.lembrarEm, '2026-12-24T15:00');
    const semHora = await ctx.api('POST', '/tarefas', { titulo: 'Pagar conta', data: '2026-12-24' });
    assert.equal(semHora.corpo.lembreteMin, null);
    assert.equal(semHora.corpo.lembrarEm, null);
    const semLembrete = await ctx.api('POST', '/tarefas', {
      titulo: 'Sem aviso',
      data: '2026-12-24',
      hora: '15:00',
      lembreteMin: null,
    });
    assert.equal(semLembrete.corpo.lembreteMin, null);
    assert.equal(semLembrete.corpo.lembrarEm, null);
  });

  it('lembrete em tarefa sem hora → 09:00 do dia', async () => {
    const r = await ctx.api('POST', '/tarefas', { titulo: 'Aluguel', data: '2027-01-05', lembreteMin: 60 });
    assert.equal(r.corpo.lembrarEm, '2027-01-05T09:00');
  });

  it('antecedência já passada mas compromisso futuro → avisa na hora do compromisso', async () => {
    const r = await ctx.api('POST', '/tarefas', { titulo: 'Ligar', hora: '14:30', lembreteMin: 60 });
    assert.equal(r.corpo.data, '2026-12-23');
    assert.equal(r.corpo.lembrarEm, '2026-12-23T14:30');
  });

  it('mudar data, hora ou antecedência rearma o lembrete; outros campos não', async () => {
    const banco = ctx.app.get<Banco>(BANCO);
    const { corpo: t } = await ctx.api('POST', '/tarefas', { titulo: 'Médico', data: '2026-12-28', hora: '10:00' });
    const marcarLembrado = () =>
      banco.db.prepare("UPDATE tarefas SET lembradoEm = '2026-12-23T13:00' WHERE id = ?").run(t.id);

    marcarLembrado();
    let r = await ctx.api('PATCH', `/tarefas/${t.id}`, { titulo: 'Médico (retorno)', prioridade: 'alta' });
    assert.equal(r.corpo.lembradoEm, '2026-12-23T13:00', 'título e prioridade não rearmam');
    assert.equal(r.corpo.lembrarEm, '2026-12-28T10:00');

    r = await ctx.api('PATCH', `/tarefas/${t.id}`, { data: '2026-12-29' });
    assert.equal(r.corpo.lembradoEm, null);
    assert.equal(r.corpo.lembrarEm, '2026-12-29T10:00');

    marcarLembrado();
    r = await ctx.api('PATCH', `/tarefas/${t.id}`, { hora: '11:30' });
    assert.equal(r.corpo.lembradoEm, null);
    assert.equal(r.corpo.lembrarEm, '2026-12-29T11:30');

    marcarLembrado();
    r = await ctx.api('PATCH', `/tarefas/${t.id}`, { lembreteMin: 45 });
    assert.equal(r.corpo.lembradoEm, null);
    assert.equal(r.corpo.lembrarEm, '2026-12-29T10:45');
  });

  it('adiar (soneca) muda lembrarEm e libera o lembrete para tocar de novo', async () => {
    const tarefas = ctx.app.get(BANCO) as Banco;
    const { corpo: t } = await ctx.api('POST', '/tarefas', { titulo: 'Remédio', hora: '14:00' });
    tarefas.db.prepare("UPDATE tarefas SET lembradoEm = '2026-12-23T14:00' WHERE id = ?").run(t.id);
    const antes = (await ctx.api('GET', `/tarefas/${t.id}`)).corpo;

    const { TarefasService } = await import('../src/tarefas/tarefas.service.js');
    const servico = ctx.app.get(TarefasService);
    const depois = servico.adiar(t.id, 15);
    assert.deepEqual(depois, { ...antes, lembrarEm: '2026-12-23T14:15', lembradoEm: null });
    assert.throws(() => servico.adiar(t.id, 0), /Adiamento inválido/);
  });

  it('concluir tarefa repetida cria a próxima ocorrência pulando as passadas', async () => {
    const casos: [string, string, string][] = [
      // repetição, data antiga, próxima esperada (agora = qua 23/12/2026 14:00, hora 09:00)
      ['diaria', '2026-12-20', '2026-12-24'],
      ['dias_uteis', '2026-12-18', '2026-12-24'],
      ['semanal', '2026-12-02', '2026-12-30'],
      ['mensal', '2026-10-10', '2027-01-10'],
    ];
    for (const [repeticao, data, esperada] of casos) {
      const { corpo: t } = await ctx.api('POST', '/tarefas', {
        titulo: `Repete ${repeticao}`,
        data,
        hora: '09:00',
        repeticao,
        lembreteMin: 10,
        prioridade: 'alta',
      });
      const r = await ctx.api<{ tarefa: Tarefa; proxima: Tarefa }>('POST', `/tarefas/${t.id}/concluir`);
      assert.equal(r.status, 200);
      assert.equal(r.corpo.tarefa.status, 'concluida');
      assert.equal(r.corpo.tarefa.concluidaEm, '2026-12-23T14:00:00');
      assert.equal(r.corpo.proxima.data, esperada, repeticao);
      assert.equal(r.corpo.proxima.status, 'pendente');
      assert.equal(r.corpo.proxima.hora, '09:00');
      assert.equal(r.corpo.proxima.repeticao, repeticao);
      assert.equal(r.corpo.proxima.prioridade, 'alta');
      assert.equal(r.corpo.proxima.lembrarEm, `${esperada}T08:50`);
    }
    // dias úteis numa sexta vai para segunda
    ctx.relogio.definir('2026-12-25T08:00');
    const { corpo: sexta } = await ctx.api('POST', '/tarefas', {
      titulo: 'Ponto',
      data: '2026-12-25',
      hora: '09:00',
      repeticao: 'dias_uteis',
    });
    const r = await ctx.api<{ proxima: Tarefa }>('POST', `/tarefas/${sexta.id}/concluir`);
    assert.equal(r.corpo.proxima.data, '2026-12-28');
  });

  it('concluir sem repetição não cria nada; concluir duas vezes é recusado; reabrir volta a pendente', async () => {
    const { corpo: t } = await ctx.api('POST', '/tarefas', { titulo: 'Uma vez' });
    const r = await ctx.api<{ proxima: null }>('POST', `/tarefas/${t.id}/concluir`);
    assert.equal(r.corpo.proxima, null);
    const outra = await ctx.api<{ message: string }>('POST', `/tarefas/${t.id}/concluir`);
    assert.equal(outra.status, 400);
    assert.match(outra.corpo.message, /já está concluída/);
    const reaberta = await ctx.api('POST', `/tarefas/${t.id}/reabrir`);
    assert.equal(reaberta.corpo.status, 'pendente');
    assert.equal(reaberta.corpo.concluidaEm, null);
    assert.equal((await ctx.api<Tarefa[]>('GET', '/tarefas')).corpo.length, 1);
  });

  it('mensal no dia 31 cai no último dia do mês mais curto e volta ao 31 depois', async () => {
    ctx.relogio.definir('2027-01-31T10:00');
    const { corpo: t } = await ctx.api('POST', '/tarefas', { titulo: 'Fatura', data: '2027-01-31', repeticao: 'mensal' });
    const fev = (await ctx.api<{ proxima: Tarefa }>('POST', `/tarefas/${t.id}/concluir`)).corpo.proxima;
    assert.equal(fev.data, '2027-02-28');
    ctx.relogio.definir('2027-02-28T10:00');
    const mar = (await ctx.api<{ proxima: Tarefa }>('POST', `/tarefas/${fev.id}/concluir`)).corpo.proxima;
    assert.equal(mar.data, '2027-03-31');
    ctx.relogio.definir('2027-03-31T10:00');
    const abr = (await ctx.api<{ proxima: Tarefa }>('POST', `/tarefas/${mar.id}/concluir`)).corpo.proxima;
    assert.equal(abr.data, '2027-04-30');
  });

  it('título de 1 a 200; 31/02 e hora inválida recusadas com mensagem clara', async () => {
    const casos: [unknown, RegExp][] = [
      [{}, /título é obrigatório/],
      [{ titulo: '   ' }, /não pode ficar vazio/],
      [{ titulo: 'x'.repeat(201) }, /no máximo 200 caracteres/],
      [{ titulo: 'Ok', data: '2026-02-31' }, /A data 31\/02\/2026 não existe/],
      [{ titulo: 'Ok', data: '31/12/2026' }, /Use o formato AAAA-MM-DD/],
      [{ titulo: 'Ok', hora: '25:00' }, /Hora inválida: "25:00". Use HH:MM/],
      [{ titulo: 'Ok', hora: '9h' }, /Hora inválida/],
      [{ titulo: 'Ok', prioridade: 'urgente' }, /Prioridade inválida/],
      [{ titulo: 'Ok', repeticao: 'anual' }, /Repetição inválida/],
      [{ titulo: 'Ok', lembreteMin: -5 }, /Antecedência do lembrete inválida/],
      [{ titulo: 'Ok', excluidaEm: 'x' }, /Campo desconhecido: "excluidaEm"/],
    ];
    for (const [corpo, mensagem] of casos) {
      const r = await ctx.api<{ message: string }>('POST', '/tarefas', corpo);
      assert.equal(r.status, 400, JSON.stringify(corpo));
      assert.match(r.corpo.message, mensagem);
    }
    assert.equal((await ctx.api('POST', '/tarefas', { titulo: 'x' })).status, 201);
    assert.equal((await ctx.api('POST', '/tarefas', { titulo: 'y'.repeat(200) })).status, 201);
    const patch = await ctx.api<{ message: string }>('PATCH', '/tarefas/1', { data: '2027-02-29' });
    assert.equal(patch.status, 400);
    assert.match(patch.corpo.message, /29\/02\/2027 não existe/);
  });

  it('excluir e desfazer recuperam a última excluída; excluidaEm nunca aparece na API', async () => {
    const a = (await ctx.api('POST', '/tarefas', { titulo: 'A' })).corpo;
    const b = (await ctx.api('POST', '/tarefas', { titulo: 'B' })).corpo;
    assert.equal((await ctx.api('DELETE', `/tarefas/${a.id}`)).status, 200);
    ctx.relogio.avancarMinutos(1);
    const excluida = await ctx.api('DELETE', `/tarefas/${b.id}`);
    assert.ok(!('excluidaEm' in (excluida.corpo as object)));
    assert.deepEqual((await ctx.api<Tarefa[]>('GET', '/tarefas')).corpo, []);
    assert.equal((await ctx.api('GET', `/tarefas/${b.id}`)).status, 404);
    assert.equal((await ctx.api('PATCH', `/tarefas/${b.id}`, { titulo: 'x' })).status, 404);

    const r1 = await ctx.api('POST', '/tarefas/desfazer');
    assert.equal(r1.status, 200);
    assert.equal(r1.corpo.titulo, 'B');
    const r2 = await ctx.api('POST', '/tarefas/desfazer');
    assert.equal(r2.corpo.titulo, 'A');
    const r3 = await ctx.api<{ message: string }>('POST', '/tarefas/desfazer');
    assert.equal(r3.status, 404);
    assert.match(r3.corpo.message, /Não há tarefa excluída/);

    const lista = (await ctx.api<Tarefa[]>('GET', '/tarefas')).corpo;
    assert.deepEqual(lista.map((t) => t.titulo), ['A', 'B']);
    for (const t of lista) {
      assert.ok(!('excluidaEm' in t));
      assert.ok(!('diaMensal' in t));
    }
  });

  it('PATCH com null limpa data/hora; campos não enviados ficam como estavam', async () => {
    const { corpo: t } = await ctx.api('POST', '/tarefas', {
      titulo: 'Estudar',
      descricao: 'NoSQL',
      data: '2026-12-26',
      hora: '19:30',
      prioridade: 'alta',
    });
    let r = await ctx.api('PATCH', `/tarefas/${t.id}`, { hora: null });
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo, { ...t, hora: null, lembrarEm: '2026-12-26T09:00' });

    r = await ctx.api('PATCH', `/tarefas/${t.id}`, { data: null });
    assert.equal(r.corpo.data, null);
    assert.equal(r.corpo.hora, null);
    assert.equal(r.corpo.lembrarEm, null);
    assert.equal(r.corpo.titulo, 'Estudar');
    assert.equal(r.corpo.descricao, 'NoSQL');
    assert.equal(r.corpo.prioridade, 'alta');

    r = await ctx.api('PATCH', `/tarefas/${t.id}`, { hora: '08:00' });
    assert.equal(r.corpo.data, '2026-12-24', 'hora sem data também vale no PATCH');
  });

  it('lista por período (de/ate inclusive); sem filtro, todas', async () => {
    for (const [titulo, data] of [['D23', '2026-12-23'], ['D25', '2026-12-25'], ['D31', '2026-12-31']] as const) {
      await ctx.api('POST', '/tarefas', { titulo, data });
    }
    await ctx.api('POST', '/tarefas', { titulo: 'Sem data' });
    const titulos = async (q: string) => (await ctx.api<Tarefa[]>('GET', `/tarefas${q}`)).corpo.map((t) => t.titulo);
    assert.deepEqual(await titulos(''), ['D23', 'D25', 'D31', 'Sem data']);
    assert.deepEqual(await titulos('?de=2026-12-24&ate=2026-12-31'), ['D25', 'D31']);
    assert.deepEqual(await titulos('?de=2026-12-25'), ['D25', 'D31']);
    const ruim = await ctx.api<{ message: string }>('GET', '/tarefas?de=2026-02-30');
    assert.equal(ruim.status, 400);
    assert.match(ruim.corpo.message, /Filtro "de" inválido/);
  });

  it('id inválido responde 400; inexistente, 404', async () => {
    assert.equal((await ctx.api('GET', '/tarefas/abc')).status, 400);
    assert.equal((await ctx.api('GET', '/tarefas/999')).status, 404);
  });

  it('emite o evento interno "tarefas" a cada mudança', async () => {
    let vezes = 0;
    ctx.eventos.on('tarefas', () => vezes++);
    const { corpo: t } = await ctx.api('POST', '/tarefas', { titulo: 'Evento' });
    await ctx.api('PATCH', `/tarefas/${t.id}`, { titulo: 'Evento 2' });
    await ctx.api('POST', `/tarefas/${t.id}/concluir`);
    await ctx.api('POST', `/tarefas/${t.id}/reabrir`);
    await ctx.api('DELETE', `/tarefas/${t.id}`);
    await ctx.api('POST', '/tarefas/desfazer');
    assert.equal(vezes, 6);
    await ctx.api('POST', '/tarefas', { titulo: '' }); // recusada: não avisa
    assert.equal(vezes, 6);
  });

  it('sem token, as rotas de tarefas respondem 401', async () => {
    const porta = ctx.app.getHttpServer().address().port;
    const r = await fetch(`http://127.0.0.1:${porta}/api/tarefas`);
    assert.equal(r.status, 401);
  });
});

describe('persistência', () => {
  const pasta = mkdtempSync(path.join(tmpdir(), 'jarvis-tarefas-'));
  after(() => rmSync(pasta, { recursive: true, force: true }));

  it('os dados continuam lá depois de fechar e reabrir o app', async () => {
    const arquivo = path.join(pasta, 'jarvis.db');
    const primeiro = await subir(arquivo);
    await primeiro.api('POST', '/tarefas', { titulo: 'Sobrevive ao reinício', data: '2026-12-24', hora: '15:00' });
    await primeiro.api('PATCH', '/config', { tratamento: 'chefe' });
    const banco = primeiro.app.get<Banco>(BANCO);
    await primeiro.app.close();
    assert.equal(banco.aberto, false, 'app.close() fecha o banco');

    const segundo = await subir(arquivo);
    const lista = (await segundo.api<Tarefa[]>('GET', '/tarefas')).corpo;
    assert.equal(lista.length, 1);
    assert.equal(lista[0]!.titulo, 'Sobrevive ao reinício');
    assert.equal(lista[0]!.lembrarEm, '2026-12-24T15:00');
    const config = (await segundo.api<{ tratamento: string }>('GET', '/config')).corpo;
    assert.equal(config.tratamento, 'chefe');
    await segundo.app.close();
  });
});
