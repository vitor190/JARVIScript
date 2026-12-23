import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  compararCronologico,
  compararNoDia,
  dataCurta,
  diasDaGrade,
  estaAtrasada,
  inicioDaSemana,
  nomeDoMes,
  tituloDoDia,
} from '../../shared/agenda.js';
import type { Tarefa } from '../../shared/tipos.js';

function tarefa(campos: Partial<Tarefa>): Tarefa {
  return {
    id: 1,
    titulo: 'T',
    descricao: '',
    data: null,
    hora: null,
    prioridade: 'normal',
    repeticao: 'nenhuma',
    lembreteMin: null,
    lembrarEm: null,
    lembradoEm: null,
    status: 'pendente',
    criadaEm: '2026-12-01T10:00:00',
    concluidaEm: null,
    ...campos,
  };
}

describe('agenda (funções da tela)', () => {
  it('grade do mês: 42 dias começando na segunda', () => {
    const dez = diasDaGrade('2026-12-23');
    assert.equal(dez.length, 42);
    assert.equal(dez[0], '2026-11-30'); // 01/12/2026 é terça
    assert.equal(dez[41], '2027-01-10');
    // mês que começa na segunda não recua
    assert.equal(diasDaGrade('2027-02-10')[0], '2027-02-01');
    // mês que começa no domingo recua 6 dias
    assert.equal(diasDaGrade('2026-11-15')[0], '2026-10-26');
  });

  it('textos em português, sem maiúsculas', () => {
    assert.equal(nomeDoMes('2026-12-23'), 'dezembro de 2026');
    assert.equal(tituloDoDia('2026-12-23'), 'quarta-feira, 23');
    assert.equal(dataCurta('2026-12-22', '2026-12-23'), 'ter 22/12');
    assert.equal(dataCurta('2027-01-05', '2026-12-23'), 'ter 05/01/2027');
    assert.equal(inicioDaSemana('2026-12-27'), '2026-12-21');
  });

  it('atrasada: pendente com momento passado; sem hora, só depois do dia', () => {
    const agora = '2026-12-23T14:00';
    assert.equal(estaAtrasada(tarefa({ data: '2026-12-23', hora: '13:59' }), agora), true);
    assert.equal(estaAtrasada(tarefa({ data: '2026-12-23', hora: '14:00' }), agora), false);
    assert.equal(estaAtrasada(tarefa({ data: '2026-12-23' }), agora), false);
    assert.equal(estaAtrasada(tarefa({ data: '2026-12-22' }), agora), true);
    assert.equal(estaAtrasada(tarefa({ data: '2026-12-22', status: 'concluida' }), agora), false);
    assert.equal(estaAtrasada(tarefa({}), agora), false);
  });

  it('ordem: com hora primeiro, pela hora; depois sem hora; listas por data', () => {
    const a = tarefa({ id: 1 });
    const b = tarefa({ id: 2, hora: '15:30' });
    const c = tarefa({ id: 3, hora: '08:00' });
    assert.deepEqual([a, b, c].sort(compararNoDia).map((t) => t.id), [3, 2, 1]);
    const d = tarefa({ id: 4, data: '2026-12-20' });
    const e = tarefa({ id: 5, data: '2026-12-19', hora: '23:00' });
    assert.deepEqual([d, e, a].sort(compararCronologico).map((t) => t.id), [5, 4, 1]);
  });
});
