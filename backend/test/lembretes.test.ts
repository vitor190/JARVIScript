import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import type { Tarefa } from '../../shared/tipos.js';
import { criarApp, escutar } from '../src/app.js';
import { EventosJarvis } from '../src/eventos.js';
import type { AvisoLembrete } from '../src/eventos.js';
import { LembretesService, TITULO_PERDIDOS, montarAviso } from '../src/lembretes/lembretes.service.js';
import { RelogioControlavel } from '../src/relogio.js';
import { textoDoAviso } from '../src/ws/gateway.js';

const TOKEN = 'token-de-teste-lembretes-123';
// Quarta-feira, 23/12/2026, 14:00 no fuso local.
const AGORA = '2026-12-23T14:00';

const abertos: INestApplication[] = [];

/** Sobe o app e guarda todo aviso de lembrete emitido (inclusive os da abertura). */
async function subir(arquivoBanco = ':memory:', relogio = new RelogioControlavel(AGORA)) {
  const eventos = new EventosJarvis();
  const avisos: AvisoLembrete[] = [];
  eventos.on('lembrete', (a) => avisos.push(a));
  const app = await criarApp({ token: TOKEN, origens: [], arquivoBanco, relogio, eventos });
  abertos.push(app);
  const porta = await escutar(app);
  async function api(metodo: string, caminho: string, corpo?: unknown): Promise<Tarefa> {
    const r = await fetch(`http://127.0.0.1:${porta}/api${caminho}`, {
      method: metodo,
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const texto = await r.text();
    assert.ok(r.ok, `${metodo} ${caminho} falhou: ${texto}`);
    return JSON.parse(texto) as Tarefa;
  }
  const lembretes = app.get(LembretesService);
  /** Põe o relógio no horário e roda uma verificação. Devolve os títulos que tocaram desde a última chamada. */
  const tocarAs = (momento: string): string[] => {
    const antes = avisos.length;
    relogio.definir(momento);
    lembretes.verificar();
    return avisos.slice(antes).flatMap((a) => a.tarefas.map((t) => t.titulo));
  };
  return { app, api, relogio, eventos, avisos, lembretes, tocarAs };
}

afterEach(async () => {
  while (abertos.length) await abertos.pop()!.close();
});

describe('lembretes', () => {
  it('cada lembrete toca uma vez só', async () => {
    const { api, avisos, tocarAs } = await subir();
    const t = await api('POST', '/tarefas', { titulo: 'Ligar para o banco', hora: '14:30' });
    assert.equal(t.lembrarEm, '2026-12-23T14:30');

    assert.deepEqual(tocarAs('2026-12-23T14:29'), []);
    assert.deepEqual(tocarAs('2026-12-23T14:30'), ['Ligar para o banco']);
    assert.deepEqual(tocarAs('2026-12-23T14:30'), [], 'a mesma rodada de novo não toca');
    assert.deepEqual(tocarAs('2026-12-23T14:31'), []);
    assert.deepEqual(tocarAs('2026-12-24T09:00'), []);
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0]!.perdidos, false);

    const depois = await api('GET', `/tarefas/${t.id}`);
    assert.equal(depois.lembradoEm, '2026-12-23T14:30:00', 'lembradoEm marcado');
  });

  it('concluída, excluída ou sem lembrete não toca', async () => {
    const { api, tocarAs } = await subir();
    const concluida = await api('POST', '/tarefas', { titulo: 'Concluída', hora: '14:10' });
    const excluida = await api('POST', '/tarefas', { titulo: 'Excluída', hora: '14:10' });
    await api('POST', '/tarefas', { titulo: 'Sem lembrete', hora: '14:10', lembreteMin: null });
    await api('POST', `/tarefas/${concluida.id}/concluir`);
    await api('DELETE', `/tarefas/${excluida.id}`);
    assert.deepEqual(tocarAs('2026-12-23T14:10'), []);
  });

  it('antecedência: 15 min antes; sem hora às 09:00; antecedência já passada toca na hora', async () => {
    const { api, tocarAs } = await subir();
    await api('POST', '/tarefas', { titulo: 'Dentista', data: '2026-12-23', hora: '15:00', lembreteMin: 15 });
    await api('POST', '/tarefas', { titulo: 'Reunião', data: '2026-12-23', hora: '14:10', lembreteMin: 60 });
    await api('POST', '/tarefas', { titulo: 'Pagar a luz', data: '2026-12-24', lembreteMin: 0 });

    assert.deepEqual(tocarAs('2026-12-23T14:09'), [], 'a hora de 60 min antes já passou: espera o compromisso');
    assert.deepEqual(tocarAs('2026-12-23T14:10'), ['Reunião']);
    assert.deepEqual(tocarAs('2026-12-23T14:44'), []);
    assert.deepEqual(tocarAs('2026-12-23T14:45'), ['Dentista']);
    assert.deepEqual(tocarAs('2026-12-24T08:59'), []);
    assert.deepEqual(tocarAs('2026-12-24T09:00'), ['Pagar a luz']);
  });

  it('soneca de 10 minutos toca de novo, uma vez', async () => {
    const { api, lembretes, tocarAs } = await subir();
    const t = await api('POST', '/tarefas', { titulo: 'Remédio', hora: '14:30' });
    assert.deepEqual(tocarAs('2026-12-23T14:30'), ['Remédio']);

    tocarAs('2026-12-23T14:32');
    const [adiada] = lembretes.adiar([t.id]);
    assert.equal(adiada!.lembrarEm, '2026-12-23T14:42');
    assert.equal(adiada!.lembradoEm, null);
    assert.equal(adiada!.hora, '14:30', 'a soneca não mexe no compromisso');

    assert.deepEqual(tocarAs('2026-12-23T14:41'), []);
    assert.deepEqual(tocarAs('2026-12-23T14:42'), ['Remédio']);
    assert.deepEqual(tocarAs('2026-12-23T14:50'), []);
    assert.deepEqual(lembretes.adiar([9999]), [], 'tarefa que não existe é ignorada');
  });

  it('perdidos com o PC desligado são avisados juntos ao abrir', async () => {
    const pasta = mkdtempSync(path.join(tmpdir(), 'jarvis-lembretes-'));
    const arquivo = path.join(pasta, 'jarvis.db');
    try {
      const primeiro = await subir(arquivo);
      await primeiro.api('POST', '/tarefas', { titulo: 'Remédio', hora: '14:10' });
      await primeiro.api('POST', '/tarefas', { titulo: 'Ligar para a mãe', hora: '14:20' });
      await primeiro.api('POST', '/tarefas', { titulo: 'Pagar a luz', data: '2026-12-23', hora: '18:00', lembreteMin: 180 });
      await primeiro.api('POST', '/tarefas', { titulo: 'Jantar', hora: '19:00' });
      await primeiro.app.close();
      abertos.length = 0;

      // Computador desligado das 14:00 às 15:00.
      const segundo = await subir(arquivo, new RelogioControlavel('2026-12-23T15:00'));
      assert.equal(segundo.avisos.length, 2, 'um aviso para os perdidos e um para o que vence agora');
      const [perdidos, agora] = segundo.avisos;
      assert.equal(perdidos!.perdidos, true);
      assert.equal(perdidos!.titulo, TITULO_PERDIDOS);
      assert.deepEqual(perdidos!.tarefas.map((t) => t.titulo), ['Remédio', 'Ligar para a mãe']);
      assert.equal(perdidos!.corpo, 'Remédio (hoje às 14:10)\nLigar para a mãe (hoje às 14:20)');
      assert.equal(agora!.perdidos, false);
      assert.deepEqual(agora!.tarefas.map((t) => t.titulo), ['Pagar a luz']);

      assert.deepEqual(segundo.tocarAs('2026-12-23T15:00'), [], 'nada toca de novo');
      assert.deepEqual(segundo.tocarAs('2026-12-23T19:00'), ['Jantar']);
      await segundo.app.close();
      abertos.length = 0;

      // Abrir de novo não repete nada.
      const terceiro = await subir(arquivo, new RelogioControlavel('2026-12-23T20:00'));
      assert.equal(terceiro.avisos.length, 0);
    } finally {
      while (abertos.length) await abertos.pop()!.close();
      rmSync(pasta, { recursive: true, force: true });
    }
  });

  it('tarefa remarcada (data, hora ou antecedência) toca de novo no novo horário', async () => {
    const { api, tocarAs } = await subir();
    const t = await api('POST', '/tarefas', { titulo: 'Reunião', hora: '14:30' });
    assert.deepEqual(tocarAs('2026-12-23T14:30'), ['Reunião']);

    // Nova hora
    let r = await api('PATCH', `/tarefas/${t.id}`, { hora: '16:00' });
    assert.equal(r.lembradoEm, null);
    assert.deepEqual(tocarAs('2026-12-23T15:59'), []);
    assert.deepEqual(tocarAs('2026-12-23T16:00'), ['Reunião']);

    // Nova antecedência: 30 min antes do mesmo compromisso (amanhã, para não estar no passado)
    r = await api('PATCH', `/tarefas/${t.id}`, { data: '2026-12-24' });
    assert.equal(r.lembrarEm, '2026-12-24T16:00');
    r = await api('PATCH', `/tarefas/${t.id}`, { lembreteMin: 30 });
    assert.equal(r.lembrarEm, '2026-12-24T15:30');
    assert.deepEqual(tocarAs('2026-12-24T15:29'), []);
    assert.deepEqual(tocarAs('2026-12-24T15:30'), ['Reunião']);
    assert.deepEqual(tocarAs('2026-12-24T16:00'), [], 'só uma vez por armação');

    // Nova data
    await api('PATCH', `/tarefas/${t.id}`, { data: '2026-12-28' });
    assert.deepEqual(tocarAs('2026-12-28T15:29'), []);
    assert.deepEqual(tocarAs('2026-12-28T15:30'), ['Reunião']);

    // Mudar só o título não rearma
    await api('PATCH', `/tarefas/${t.id}`, { titulo: 'Reunião com o time' });
    assert.deepEqual(tocarAs('2026-12-28T15:31'), []);
  });

  it('texto do aviso: um lembrete e o aviso dos perdidos', () => {
    const base: Tarefa = {
      id: 1, titulo: 'Dentista', descricao: 'Levar o raio-x\nsegunda linha', data: '2026-12-23', hora: '15:00',
      prioridade: 'normal', repeticao: 'nenhuma', lembreteMin: 15, lembrarEm: '2026-12-23T14:45', lembradoEm: null,
      status: 'pendente', criadaEm: '2026-12-01T10:00:00', concluidaEm: null,
    };
    const um = montarAviso([base], false, '2026-12-23T14:45');
    assert.equal(um.titulo, 'Lembrete: Dentista');
    assert.equal(um.corpo, 'Hoje às 15:00 · Levar o raio-x');
    assert.equal(textoDoAviso(um), 'Lembrete: Dentista · Hoje às 15:00 · Levar o raio-x');

    const amanha = montarAviso([{ ...base, data: '2026-12-24', hora: null, descricao: '' }], false, AGORA);
    assert.equal(amanha.corpo, 'Amanhã');

    const muitos = Array.from({ length: 7 }, (_, i) => ({ ...base, id: i, titulo: `T${i}`, data: '2026-12-21', hora: null }));
    const perdidos = montarAviso(muitos, true, AGORA);
    assert.equal(perdidos.corpo.split('\n').length, 6);
    assert.equal(perdidos.corpo.split('\n')[0], 'T0 (seg 21/12)');
    assert.equal(perdidos.corpo.split('\n')[5], 'e mais 2');
  });
});
