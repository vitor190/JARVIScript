import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extrairDuracao, extrairTempo } from '../../shared/interpretador/extrairTempo.js';
import { lerNumero } from '../../shared/interpretador/numeros.js';
import { dividir } from '../../shared/interpretador/texto.js';

// Quarta-feira, 23/12/2026, 14:00.
const AGORA = '2026-12-23T14:00';

function tempo(texto: string, agora = AGORA) {
  const t = extrairTempo(texto, agora);
  return { data: t.data, hora: t.hora, repeticao: t.repeticao, resto: t.resto };
}

describe('números por extenso', () => {
  const ler = (texto: string) => lerNumero(dividir(texto), 0)?.valor ?? null;
  it('lê de um a trinta e mais', () => {
    assert.equal(ler('um'), 1);
    assert.equal(ler('uma'), 1);
    assert.equal(ler('duas'), 2);
    assert.equal(ler('três'), 3);
    assert.equal(ler('quatorze'), 14);
    assert.equal(ler('catorze'), 14);
    assert.equal(ler('dezenove'), 19);
    assert.equal(ler('vinte'), 20);
    assert.equal(ler('vinte e cinco'), 25);
    assert.equal(ler('trinta e um'), 31);
    assert.equal(ler('trinta'), 30);
    assert.equal(ler('45'), 45);
    assert.equal(ler('dentista'), null);
  });
  it('"dezenove e trinta" lê só o 19', () => {
    const r = lerNumero(dividir('dezenove e trinta'), 0);
    assert.deepEqual(r, { valor: 19, prox: 1 });
  });
});

describe('extrairTempo', () => {
  it('amanhã às três da tarde', () => {
    assert.deepEqual(tempo('ligar pro dentista amanhã às três da tarde'), {
      data: '2026-12-24',
      hora: '15:00',
      repeticao: null,
      resto: 'ligar pro dentista',
    });
  });

  it('sexta-feira às dezenove e trinta', () => {
    assert.deepEqual(tempo('estudar NoSQL na sexta-feira às dezenove e trinta'), {
      data: '2026-12-25',
      hora: '19:30',
      repeticao: null,
      resto: 'estudar NoSQL',
    });
  });

  it('daqui a 10 minutos', () => {
    assert.deepEqual(tempo('daqui a 10 minutos de tirar o bolo do forno'), {
      data: '2026-12-23',
      hora: '14:10',
      repeticao: null,
      resto: 'de tirar o bolo do forno',
    });
  });

  it('todo dia às 9h', () => {
    const t = tempo('tomar água todo dia às 9h');
    assert.equal(t.hora, '09:00');
    assert.equal(t.repeticao, 'diaria');
    assert.equal(t.data, '2026-12-24', '9h já passou hoje: começa amanhã');
    assert.equal(t.resto, 'tomar água');
  });

  it('dia 5 cai no próximo dia 5', () => {
    assert.deepEqual(tempo('pagar o aluguel dia 5'), { data: '2027-01-05', hora: null, repeticao: null, resto: 'pagar o aluguel' });
    assert.equal(tempo('dia 23').data, '2026-12-23', 'hoje mesmo');
    assert.equal(tempo('dia 31').data, '2026-12-31');
    assert.equal(tempo('dia 30', '2027-02-10T10:00').data, '2027-03-30', 'fevereiro não tem dia 30');
  });

  it('sexta às 10h', () => {
    assert.deepEqual(tempo('o dentista para sexta às 10h'), { data: '2026-12-25', hora: '10:00', repeticao: null, resto: 'o dentista' });
  });

  it('depois de amanhã', () => {
    assert.deepEqual(tempo('pagar a luz depois de amanhã'), { data: '2026-12-25', hora: null, repeticao: null, resto: 'pagar a luz' });
  });

  it('25/12 e 25/12/2027', () => {
    assert.equal(tempo('ceia 25/12').data, '2026-12-25');
    assert.equal(tempo('ceia em 25/12/2027').data, '2027-12-25');
    assert.equal(tempo('ceia em 25/12/2027').resto, 'ceia');
    assert.equal(tempo('aniversário 10/03').data, '2027-03-10', 'já passou este ano: ano que vem');
  });

  it('dia vinte e cinco de janeiro', () => {
    assert.deepEqual(tempo('renovar o seguro dia vinte e cinco de janeiro'), {
      data: '2027-01-25',
      hora: null,
      repeticao: null,
      resto: 'renovar o seguro',
    });
    assert.equal(tempo('reunião 3 de março de 2028').data, '2028-03-03');
    assert.equal(tempo('reunião no dia 30 de fevereiro').data, null, 'data que não existe não vira data');
  });

  it('meio-dia e meia-noite', () => {
    assert.equal(tempo('almoço ao meio-dia').hora, '12:00');
    assert.equal(tempo('almoço ao meio dia').hora, '12:00');
    assert.equal(tempo('almoço ao meio-dia').resto, 'almoço');
    assert.equal(tempo('almoço meio-dia e meia').hora, '12:30');
    assert.equal(tempo('dormir à meia-noite').hora, '00:00');
  });

  it('8 e meia da manhã', () => {
    assert.deepEqual(tempo('academia amanhã 8 e meia da manhã'), { data: '2026-12-24', hora: '08:30', repeticao: null, resto: 'academia' });
    assert.equal(tempo('academia às oito e meia da manhã').hora, '08:30');
    assert.equal(tempo('jantar às 8 da noite').hora, '20:00');
    assert.equal(tempo('jantar às onze da noite').hora, '23:00');
    assert.equal(tempo('amanhã de manhã às 10').hora, '10:00');
    assert.equal(tempo('hoje à noite às 9').hora, '21:00', 'período solto vale para a hora');
  });

  it('daqui a uma hora e meia', () => {
    assert.deepEqual(tempo('daqui a uma hora e meia tirar a roupa'), { data: '2026-12-23', hora: '15:30', repeticao: null, resto: 'tirar a roupa' });
    assert.equal(tempo('em meia hora').hora, '14:30');
    assert.equal(tempo('daqui a 2 horas e 15 minutos').hora, '16:15');
    assert.equal(tempo('daqui a 11 horas').data, '2026-12-24', 'passa da meia-noite');
    assert.equal(tempo('daqui a 3 dias').data, '2026-12-26');
    assert.equal(tempo('daqui a 3 dias').hora, null);
  });

  it('toda segunda', () => {
    assert.deepEqual(tempo('reunião de equipe toda segunda às 9h'), {
      data: '2026-12-28',
      hora: '09:00',
      repeticao: 'semanal',
      resto: 'reunião de equipe',
    });
    assert.equal(tempo('feira todo sábado').data, '2026-12-26');
    assert.equal(tempo('feira todos os sábados').repeticao, 'semanal');
    assert.equal(tempo('yoga nas quartas').repeticao, 'semanal');
    assert.equal(tempo('yoga toda quarta às 18h').data, '2026-12-23', 'hoje é quarta e 18h ainda não passou');
    assert.equal(tempo('yoga toda quarta às 8h').data, '2026-12-30', '8h já passou hoje');
  });

  it('outras repetições', () => {
    assert.deepEqual(tempo('ponto nos dias úteis às 8h'), { data: '2026-12-24', hora: '08:00', repeticao: 'dias_uteis', resto: 'ponto' });
    assert.equal(tempo('ponto de segunda a sexta').repeticao, 'dias_uteis');
    assert.deepEqual(tempo('pagar o cartão todo dia 10'), { data: '2027-01-10', hora: null, repeticao: 'mensal', resto: 'pagar o cartão' });
    assert.equal(tempo('backup toda semana').repeticao, 'semanal');
    assert.equal(tempo('backup mensalmente').repeticao, 'mensal');
    assert.equal(tempo('tomar remédio todos os dias').repeticao, 'diaria');
  });

  it('hora de 1 a 6 sem período = tarde', () => {
    assert.equal(tempo('reunião às 3').hora, '15:00');
    assert.equal(tempo('reunião às 1').hora, '13:00');
    assert.equal(tempo('reunião à uma').hora, '13:00');
    assert.equal(tempo('reunião às 6').hora, '18:00');
    assert.equal(tempo('reunião às 7').hora, '07:00');
    assert.equal(tempo('reunião às 12').hora, '12:00');
    assert.equal(tempo('reunião às 3 da manhã').hora, '03:00');
    assert.equal(tempo('reunião às 3 da madrugada').hora, '03:00');
    assert.equal(tempo('reunião às 03:00').hora, '03:00', 'escrito com zero é madrugada');
    assert.equal(tempo('reunião às 15:30').hora, '15:30');
    assert.equal(tempo('reunião às 4h30').hora, '16:30');
  });

  it('não confunde artigo com hora nem números soltos', () => {
    assert.deepEqual(tempo('lavar as roupas'), { data: null, hora: null, repeticao: null, resto: 'lavar as roupas' });
    assert.equal(tempo('comprar 2 pães').hora, null);
    assert.equal(tempo('comprar 2 pães').resto, 'comprar 2 pães');
    assert.equal(tempo('ir a 3 lojas').hora, null);
    assert.deepEqual(tempo('tomar remédio de 8 em 8 horas').hora, null, 'intervalo não é "daqui a"');
  });

  it('antecedência do lembrete', () => {
    const t = extrairTempo('dentista amanhã às 10h, 30 minutos antes', AGORA);
    assert.equal(t.lembreteMin, 30);
    assert.equal(t.hora, '10:00');
    assert.equal(extrairTempo('voo sexta às 8h com uma hora de antecedência', AGORA).lembreteMin, 60);
  });
});

describe('extrairDuracao', () => {
  it('acha a duração em qualquer lugar', () => {
    assert.deepEqual(extrairDuracao('15 minutos'), { minutos: 15, resto: '' });
    assert.deepEqual(extrairDuracao('o dentista por meia hora'), { minutos: 30, resto: 'o dentista' });
    assert.equal(extrairDuracao('o dentista'), null);
  });
});
