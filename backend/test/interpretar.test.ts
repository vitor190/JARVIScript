import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Acao, Tarefa } from '../../shared/tipos.js';
import { buscarTarefa, distancia } from '../../shared/interpretador/buscaTarefa.js';
import { interpretar } from '../../shared/interpretador/interpretar.js';
import { resumoDoDia } from '../../shared/interpretador/resumos.js';

// Quarta-feira, 23/12/2026, 14:00.
const AGORA = '2026-12-23T14:00';

let proximoId = 1;
function tarefa(campos: Partial<Tarefa> & { titulo: string }): Tarefa {
  return {
    id: proximoId++,
    descricao: '',
    data: null,
    hora: null,
    prioridade: 'normal',
    repeticao: 'nenhuma',
    lembreteMin: null,
    lembrarEm: null,
    lembradoEm: null,
    status: 'pendente',
    criadaEm: '2026-12-20T10:00:00',
    concluidaEm: null,
    ...campos,
  };
}

const relatorio = tarefa({ titulo: 'Entregar relatório', data: '2026-12-23', hora: '15:30' });
const nosql = tarefa({ titulo: 'Estudar NoSQL', data: '2026-12-23' });
const dentista = tarefa({ titulo: 'Ligar pro dentista', data: '2026-12-24', hora: '15:00', lembradoEm: '2026-12-23T13:00:00' });
const luz = tarefa({ titulo: 'Pagar a conta de luz', data: '2026-12-22' });
const feira = tarefa({ titulo: 'Fazer a feira', data: '2026-12-26', hora: '09:00' });
const bolo = tarefa({ titulo: 'Tirar o bolo do forno', data: '2026-12-23', hora: '13:50', lembradoEm: '2026-12-23T13:50:00' });
const concluida = tarefa({ titulo: 'Comprar presentes', data: '2026-12-23', status: 'concluida', concluidaEm: '2026-12-23T11:00:00' });
const TAREFAS = [relatorio, nosql, dentista, luz, feira, bolo, concluida];

const ctx = { agora: AGORA, tarefas: TAREFAS, tratamento: 'senhor' };

function pedir(texto: string) {
  return interpretar(texto, ctx);
}

/** Pede e confere que veio uma ação só; devolve ela e a fala. */
function umaAcao(texto: string): { acao: Acao; fala: string } {
  const r = pedir(texto);
  assert.ok(r, `"${texto}" deveria ser entendido`);
  assert.equal(r.acoes.length, 1, `"${texto}" deveria ter uma ação; veio: ${JSON.stringify(r)}`);
  return { acao: r.acoes[0]!, fala: r.fala };
}

const CAMPOS_ACAO = ['tipo', 'id', 'titulo', 'descricao', 'data', 'hora', 'prioridade', 'repeticao', 'lembreteMin', 'minutos'];

describe('interpretar: tabela da seção 5.6', () => {
  it('me lembra de ligar pro dentista amanhã às três da tarde', () => {
    const { acao, fala } = umaAcao('me lembra de ligar pro dentista amanhã às três da tarde');
    assert.deepEqual(Object.keys(acao).sort(), [...CAMPOS_ACAO].sort(), 'formato da seção 5.5');
    assert.equal(acao.tipo, 'criar');
    assert.equal(acao.titulo, 'Ligar pro dentista');
    assert.equal(acao.data, '2026-12-24');
    assert.equal(acao.hora, '15:00');
    assert.equal(acao.id, null);
    assert.equal(acao.repeticao, null);
    assert.match(fala, /ligar pro dentista, amanhã às 15:00/);
  });

  it('cria uma tarefa: estudar NoSQL na sexta-feira às dezenove e trinta', () => {
    const { acao } = umaAcao('cria uma tarefa: estudar NoSQL na sexta-feira às dezenove e trinta');
    assert.equal(acao.tipo, 'criar');
    assert.equal(acao.titulo, 'Estudar NoSQL');
    assert.equal(acao.data, '2026-12-25');
    assert.equal(acao.hora, '19:30');
  });

  it('me lembra daqui a 10 minutos de tirar o bolo do forno', () => {
    const { acao } = umaAcao('me lembra daqui a 10 minutos de tirar o bolo do forno');
    assert.equal(acao.tipo, 'criar');
    assert.equal(acao.titulo, 'Tirar o bolo do forno');
    assert.equal(acao.data, '2026-12-23');
    assert.equal(acao.hora, '14:10');
  });

  it('me lembre de tomar água todo dia às 9h', () => {
    const { acao, fala } = umaAcao('me lembre de tomar água todo dia às 9h');
    assert.equal(acao.tipo, 'criar');
    assert.equal(acao.titulo, 'Tomar água');
    assert.equal(acao.hora, '09:00');
    assert.equal(acao.repeticao, 'diaria');
    assert.match(fala, /todo dia às 09:00/);
  });

  it('anota aí: pagar o aluguel dia 5', () => {
    const { acao } = umaAcao('anota aí: pagar o aluguel dia 5');
    assert.equal(acao.tipo, 'criar');
    assert.equal(acao.titulo, 'Pagar o aluguel');
    assert.equal(acao.data, '2027-01-05');
    assert.equal(acao.hora, null);
  });

  it('marca a tarefa entregar relatório como concluída', () => {
    const { acao, fala } = umaAcao('marca a tarefa entregar relatório como concluída');
    assert.equal(acao.tipo, 'concluir');
    assert.equal(acao.id, relatorio.id);
    assert.match(fala, /entregar relatório/);
  });

  it('apaga a tarefa do dentista', () => {
    const { acao } = umaAcao('apaga a tarefa do dentista');
    assert.equal(acao.tipo, 'excluir');
    assert.equal(acao.id, dentista.id);
  });

  it('muda o dentista para sexta às 10h', () => {
    const { acao, fala } = umaAcao('muda o dentista para sexta às 10h');
    assert.equal(acao.tipo, 'atualizar');
    assert.equal(acao.id, dentista.id);
    assert.equal(acao.data, '2026-12-25');
    assert.equal(acao.hora, '10:00');
    assert.equal(acao.titulo, null, 'título não foi mencionado');
    assert.match(fala, /sexta-feira, dia 25 às 10:00/);
  });

  it('adia 15 minutos: adia a última lembrada', () => {
    const { acao, fala } = umaAcao('adia 15 minutos');
    assert.equal(acao.tipo, 'adiar');
    assert.equal(acao.id, bolo.id, 'o bolo tocou por último (13:50)');
    assert.equal(acao.minutos, 15);
    assert.match(fala, /às 14:15/);
  });

  it('qual a tarefa que eu tenho que fazer hoje? (resumo do dia com atrasadas)', () => {
    const r = pedir('qual a tarefa que eu tenho que fazer hoje?');
    assert.ok(r);
    assert.deepEqual(r.acoes, []);
    assert.equal(
      r.fala,
      'Para hoje, senhor, há duas tarefas: às 15:30, entregar relatório; e estudar NoSQL. ' +
        'Há também duas atrasadas: pagar a conta de luz; e tirar o bolo do forno.',
    );
  });

  it('o que tenho marcado esta semana?', () => {
    const r = pedir('o que tenho marcado esta semana?');
    assert.ok(r);
    assert.deepEqual(r.acoes, []);
    assert.match(r.fala, /^Até o fim da semana, senhor, há quatro tarefas: hoje às 15:30, entregar relatório; hoje, estudar NoSQL; amanhã às 15:00, ligar pro dentista; e sábado às 09:00, fazer a feira\./);
    assert.match(r.fala, /duas atrasadas/);
  });

  it('qual a próxima tarefa?', () => {
    const r = pedir('qual a próxima tarefa?');
    assert.ok(r);
    assert.equal(r.fala, 'A próxima é entregar relatório, hoje às 15:30, senhor.');
  });

  it('que horas são? / que dia é hoje?', () => {
    assert.deepEqual(pedir('que horas são?'), { fala: 'Agora são 14:00, senhor.', acoes: [] });
    assert.deepEqual(pedir('que dia é hoje?'), { fala: 'Hoje é quarta-feira, 23 de dezembro de 2026, senhor.', acoes: [] });
  });

  it('qual a capital da França? → null', () => {
    assert.equal(pedir('qual a capital da França?'), null);
  });
});

describe('interpretar: casos extras', () => {
  const criar = (texto: string) => {
    const { acao } = umaAcao(texto);
    assert.equal(acao.tipo, 'criar');
    return acao;
  };

  it('depois de amanhã, 25/12, dia vinte e cinco de janeiro', () => {
    assert.equal(criar('me lembra de pagar a luz depois de amanhã').data, '2026-12-25');
    assert.equal(criar('anota: ceia na casa da vó 25/12').data, '2026-12-25');
    assert.equal(criar('anota: ceia na casa da vó 25/12').titulo, 'Ceia na casa da vó');
    const seguro = criar('me lembra de renovar o seguro dia vinte e cinco de janeiro');
    assert.equal(seguro.data, '2027-01-25');
    assert.equal(seguro.titulo, 'Renovar o seguro');
  });

  it('meio-dia, 8 e meia da manhã, daqui a uma hora e meia', () => {
    assert.equal(criar('me lembra de almoçar com a Ana amanhã ao meio-dia').hora, '12:00');
    const academia = criar('me lembra da academia amanhã às 8 e meia da manhã');
    assert.equal(academia.hora, '08:30');
    assert.equal(academia.data, '2026-12-24');
    const roupa = criar('me lembra daqui a uma hora e meia de tirar a roupa do varal');
    assert.equal(roupa.data, '2026-12-23');
    assert.equal(roupa.hora, '15:30');
    assert.equal(roupa.titulo, 'Tirar a roupa do varal');
  });

  it('toda segunda', () => {
    const r = criar('cria uma tarefa reunião de equipe toda segunda às 9h');
    assert.equal(r.repeticao, 'semanal');
    assert.equal(r.data, '2026-12-28');
    assert.equal(r.hora, '09:00');
    assert.equal(r.titulo, 'Reunião de equipe');
  });

  it('hora de 1 a 6 sem período = tarde', () => {
    assert.equal(criar('me lembra de ligar para a mãe às 4').hora, '16:00');
    assert.equal(criar('me lembra de ligar para a mãe às 4 da manhã').hora, '04:00');
  });

  it('hora sem dia: hoje se não passou, senão amanhã', () => {
    assert.equal(criar('me lembra de beber água às 16h').data, '2026-12-23');
    assert.equal(criar('me lembra de beber água às 16h').titulo, 'Beber água');
    assert.equal(criar('me lembra de beber água às 10h').data, '2026-12-24');
  });

  it('variações de pedido', () => {
    assert.equal(criar('Jarvis, me lembra de comprar pão amanhã').titulo, 'Comprar pão');
    assert.equal(criar('tenho que pagar o boleto sexta').titulo, 'Pagar o boleto');
    assert.equal(criar('agenda dentista amanhã às 10h').titulo, 'Dentista');
    assert.equal(criar('me lembra de enviar a proposta, é urgente').prioridade, 'alta');
    const semData = criar('anota: ler o livro de algoritmos');
    assert.equal(semData.data, null);
    assert.equal(semData.titulo, 'Ler o livro de algoritmos');
  });

  it('pedido de criar sem o que fazer pergunta', () => {
    const r = pedir('me lembra amanhã às 10h');
    assert.ok(r);
    assert.deepEqual(r.acoes, []);
    assert.match(r.fala, /\?$/);
  });

  it('concluir, reabrir, desfazer e adiar com alvo', () => {
    assert.equal(umaAcao('terminei o relatório').acao.id, relatorio.id);
    assert.equal(umaAcao('conclui estudar nosql').acao.tipo, 'concluir');
    const reabrir = umaAcao('reabre comprar presentes').acao;
    assert.equal(reabrir.tipo, 'reabrir');
    assert.equal(reabrir.id, concluida.id);
    assert.equal(umaAcao('desfaz').acao.tipo, 'desfazer');
    const adiar = umaAcao('adia o dentista meia hora').acao;
    assert.deepEqual([adiar.tipo, adiar.id, adiar.minutos], ['adiar', dentista.id, 30]);
    const remarcar = umaAcao('adia a feira para domingo').acao;
    assert.deepEqual([remarcar.tipo, remarcar.id, remarcar.data], ['atualizar', feira.id, '2026-12-27']);
  });

  it('renomear', () => {
    const { acao } = umaAcao('muda o nome do dentista para Ligar para a clínica');
    assert.deepEqual([acao.tipo, acao.id, acao.titulo], ['atualizar', dentista.id, 'Ligar para a clínica']);
  });

  it('resumos de outros dias e atrasadas', () => {
    assert.equal(pedir('o que tenho amanhã?')!.fala, 'Para amanhã, senhor, há uma tarefa: às 15:00, ligar pro dentista.');
    assert.equal(pedir('tenho algo no domingo?')!.fala, 'Nada marcado para domingo, dia 27, senhor.');
    assert.match(pedir('quais tarefas estão atrasadas?')!.fala, /duas tarefas atrasadas: pagar a conta de luz; e tirar o bolo do forno/);
  });

  it('o que não é com ele devolve null', () => {
    assert.equal(pedir('conta uma piada'), null);
    assert.equal(pedir('qual o sentido da vida?'), null);
    assert.equal(pedir(''), null);
  });
});

describe('busca por nome tolera erros', () => {
  it('distância de edição', () => {
    assert.equal(distancia('dentista', 'dentixta'), 1);
    assert.equal(distancia('', 'abc'), 3);
    assert.equal(distancia('kitten', 'sitting'), 3);
  });

  it('acha com letras trocadas, faltando ou sobrando', () => {
    const achar = (consulta: string) => {
      const r = buscarTarefa(consulta, TAREFAS);
      return r.tipo === 'uma' ? r.tarefa.titulo : r.tipo;
    };
    assert.equal(achar('dentixta'), 'Ligar pro dentista');
    assert.equal(achar('entrega relatoro'), 'Entregar relatório');
    assert.equal(achar('estuda nosql'), 'Estudar NoSQL');
    assert.equal(achar('ligar pro dentita'), 'Ligar pro dentista');
  });

  it('no interpretador, com erro de transcrição', () => {
    assert.equal(umaAcao('apaga a tarefa do dentixta').acao.id, dentista.id);
    assert.equal(umaAcao('marca entrega do relatoro como feita').acao.id, relatorio.id);
  });

  it('não acha o que não existe e pergunta quando há mais de uma', () => {
    assert.equal(buscarTarefa('passear com o cachorro', TAREFAS).tipo, 'nenhuma');
    const varias = [tarefa({ titulo: 'Ligar para o banco' }), tarefa({ titulo: 'Ligar para a escola' })];
    assert.equal(buscarTarefa('ligar', varias).tipo, 'varias');
    const r = interpretar('apaga ligar', { agora: AGORA, tarefas: varias });
    assert.ok(r);
    assert.deepEqual(r.acoes, []);
    assert.match(r.fala, /Achei mais de uma: ligar para o banco; e ligar para a escola\. Qual delas, senhor\?/);
    const nada = interpretar('apaga a tarefa do cachorro', ctx);
    assert.deepEqual(nada?.acoes, []);
    assert.match(nada!.fala, /Não achei nenhuma tarefa parecida com "cachorro"/);
  });

  it('a mesma tarefa repetida fica com a ocorrência mais próxima', () => {
    const lista = [tarefa({ titulo: 'Tomar remédio', data: '2026-12-25' }), tarefa({ titulo: 'Tomar remédio', data: '2026-12-24' })];
    const r = buscarTarefa('remedio', lista);
    assert.equal(r.tipo, 'uma');
    assert.equal(r.tipo === 'uma' && r.tarefa.data, '2026-12-24');
  });
});

describe('resumos', () => {
  it('exemplo da seção 2', () => {
    assert.equal(
      resumoDoDia([relatorio, nosql], '2026-12-23', AGORA, 'senhor'),
      'Para hoje, senhor, há duas tarefas: às 15:30, entregar relatório; e estudar NoSQL.',
    );
  });
  it('dia vazio e só atrasadas', () => {
    assert.equal(resumoDoDia([], '2026-12-23', AGORA, 'senhor'), 'Nada marcado para hoje, senhor.');
    assert.equal(resumoDoDia([luz], '2026-12-23', AGORA, 'senhor'), 'Nada marcado para hoje, senhor. Mas há uma atrasada: pagar a conta de luz.');
  });
});
