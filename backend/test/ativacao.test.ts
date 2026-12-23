import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { acharAtivacao } from '../src/voz/ativacao.js';

// Tabela da seção 5.4: saídas reais do modelo que devem acordar, e frases que não podem.
describe('palavra de ativação (tabela de 5.4)', () => {
  const devemAcordar: [string, string][] = [
    // Variantes do nome no começo da frase.
    ['Jarvis, que horas são?', 'que horas são?'],
    ['Jarviso, que horas são?', 'que horas são?'],
    ['Jarvisto que horas são.', 'que horas são.'],
    ['Jarvisz, o que eu tenho hoje?', 'o que eu tenho hoje?'],
    ['Jervis, anota comprar pão.', 'anota comprar pão.'],
    ['Jávis, que horas são?', 'que horas são?'],
    // O nome partido em duas palavras.
    ['Já avis, que horas são?', 'que horas são?'],
    ['Já avise quais são as tarefas de hoje?', 'quais são as tarefas de hoje?'],
    ['Já vis, o que tenho amanhã?', 'o que tenho amanhã?'],
    // Só a palavra.
    ['Tervis', ''],
    ['Gravis.', ''],
    ['Chaves?', ''],
    ['Ei Braves', ''],
    ['Jarvis', ''],
    ['Já avis', ''],
    // O nome no fim.
    ['Que horas são, Jarvis?', 'Que horas são'],
    ['Que horas são Jarvis?', 'Que horas são'],
    ['O que eu tenho para hoje, Jarvis?', 'O que eu tenho para hoje'],
    // Até a quarta palavra.
    ['Ok, Jarvis, que horas são?', 'que horas são?'],
    ['Bom dia senhor Jarvis, o que tenho hoje?', 'o que tenho hoje?'],
  ];

  for (const [frase, pedido] of devemAcordar) {
    it(`acorda: "${frase}"`, () => {
      const r = acharAtivacao(frase);
      assert.ok(r, 'deveria acordar');
      assert.equal(r.pedido, pedido);
    });
  }

  const naoPodem = [
    'Eu já vi esse filme ontem.',
    'Já avisei o João sobre a festa.',
    'As chaves estão em cima da mesa.',
    'Já é isso mesmo, pode fechar.',
    'Já vi.',
    // Mais do mesmo jeito: "Tervis", "Chaves" etc. só valem sozinhos; o nome só nas 4 primeiras ou na última.
    'Onde estão as chaves?',
    'Que horas são tervis isso',
    'Amanhã eu vou falar com o Jarvis sobre a reunião.',
    'Javali',
    '',
    '...',
  ];

  for (const frase of naoPodem) {
    it(`não acorda: "${frase}"`, () => {
      assert.equal(acharAtivacao(frase), null);
    });
  }

  it('compara sem acentos e sem maiúsculas, mas devolve o pedido como foi dito', () => {
    assert.deepEqual(acharAtivacao('JÁRVIS, ANOTA REUNIÃO às 15h'), { nome: 'JÁRVIS', pedido: 'ANOTA REUNIÃO às 15h' });
    assert.deepEqual(acharAtivacao('já AVIS, me lembra'), { nome: 'já AVIS', pedido: 'me lembra' });
  });
});
