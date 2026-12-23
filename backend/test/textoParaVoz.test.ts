import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dividirFrases, frasesParaVoz, horaFalada, textoParaVoz } from '../src/voz/textoParaVoz.js';

describe('texto para a voz', () => {
  it('horas: 15:30, 15:00, 09:05, 00:00, 12:00, 01:00', () => {
    assert.equal(textoParaVoz('Dentista às 15:30.'), 'Dentista às 15 e 30.');
    assert.equal(textoParaVoz('Dentista às 15:00.'), 'Dentista às 15 horas.');
    assert.equal(textoParaVoz('Reunião às 09:05.'), 'Reunião às 9 e 5.');
    assert.equal(textoParaVoz('Backup às 00:00.'), 'Backup às meia-noite.');
    assert.equal(textoParaVoz('Almoço às 12:00, café às 12:30.'), 'Almoço às meio-dia, café às meio-dia e 30.');
    assert.equal(textoParaVoz('Remédio às 01:00.'), 'Remédio às 1 hora.');
    assert.equal(horaFalada(0, 15), 'meia-noite e 15');
  });

  it('horas no formato 9h, 9h30, 14 h, 0h', () => {
    assert.equal(textoParaVoz('Academia às 9h.'), 'Academia às 9 horas.');
    assert.equal(textoParaVoz('Aula às 9h30.'), 'Aula às 9 e 30.');
    assert.equal(textoParaVoz('Ônibus às 14 h.'), 'Ônibus às 14 horas.');
    assert.equal(textoParaVoz('Até 0h.'), 'Até meia-noite.');
    assert.equal(textoParaVoz('Às 1h.'), 'Às 1 hora.');
  });

  it('datas: 25/12, 01/01, com ano, e o dia abreviado dos lembretes', () => {
    assert.equal(textoParaVoz('Natal em 25/12.'), 'Natal em 25 de dezembro.');
    assert.equal(textoParaVoz('Volta em 01/01.'), 'Volta em primeiro de janeiro.');
    assert.equal(textoParaVoz('Prova em 05/03/2027.'), 'Prova em 5 de março de 2027.');
    assert.equal(textoParaVoz('Lembrete: Dentista · qua 23/12 às 09:00'), 'Lembrete: Dentista, quarta, 23 de dezembro às 9 horas.');
    // Não é data: fica como está.
    assert.equal(textoParaVoz('Nota 45/99.'), 'Nota 45/99.');
  });

  it('minutos abreviados', () => {
    assert.equal(textoParaVoz('Adiado por 10 min.'), 'Adiado por 10 minutos.');
    assert.equal(textoParaVoz('Falta 1 min'), 'Falta 1 minuto.');
  });

  it('remove marcação: negrito, itálico, código, títulos, listas, links e HTML', () => {
    assert.equal(textoParaVoz('**Anotado**, _senhor_.'), 'Anotado, senhor.');
    assert.equal(textoParaVoz('# Hoje\n- Dentista\n- Mercado'), 'Hoje. Dentista. Mercado.');
    assert.equal(textoParaVoz('Veja [a agenda](https://exemplo.com) agora.'), 'Veja a agenda agora.');
    assert.equal(textoParaVoz('Use `npm run dev`.'), 'Use npm run dev.');
    assert.equal(textoParaVoz('<b>Pronto</b>, senhor.'), 'Pronto, senhor.');
    assert.equal(textoParaVoz('1. Café\n2. Pão'), 'Café. Pão.');
  });

  it('remove emojis (inclusive compostos e bandeiras)', () => {
    assert.equal(textoParaVoz('Feito! ✅ 🎉'), 'Feito!');
    assert.equal(textoParaVoz('Bom dia 👋🏽, senhor ❤️'), 'Bom dia, senhor.');
    assert.equal(textoParaVoz('Família 👨‍👩‍👧 e Brasil 🇧🇷.'), 'Família e Brasil.');
    assert.deepEqual(frasesParaVoz('🎉🎉'), []);
  });

  it('divide em frases, juntando as muito curtas com a seguinte', () => {
    assert.deepEqual(
      dividirFrases('Anotado, senhor. Dentista amanhã às 15 horas. Quer que eu avise antes?'),
      ['Anotado, senhor.', 'Dentista amanhã às 15 horas.', 'Quer que eu avise antes?'],
    );
    assert.deepEqual(dividirFrases('Sim. Anotei o mercado para hoje!'), ['Sim. Anotei o mercado para hoje!']);
    assert.deepEqual(dividirFrases('Uma coisa; outra coisa maior.'), ['Uma coisa; outra coisa maior.']);
    assert.deepEqual(dividirFrases(''), []);
  });

  it('frases prontas a partir de uma fala do assistente', () => {
    assert.deepEqual(frasesParaVoz('Anotado, senhor. Dentista amanhã às 15:00.\nAté já! 😊'), [
      'Anotado, senhor.',
      'Dentista amanhã às 15 horas.',
      'Até já!',
    ]);
  });
});
