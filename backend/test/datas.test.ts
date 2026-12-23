import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  carimboLocal,
  dataLocal,
  dataValida,
  diaDaSemana,
  horaLocal,
  horaValida,
  momentoLocal,
  proximoDiaUtil,
  somarDias,
  somarMeses,
  somarMinutos,
  ultimoDiaDoMes,
} from '../../shared/datas.js';

describe('datas (shared)', () => {
  it('valida datas que existem e recusa as que não existem', () => {
    assert.equal(dataValida('2026-12-23'), true);
    assert.equal(dataValida('2028-02-29'), true);
    assert.equal(dataValida('2026-02-29'), false);
    assert.equal(dataValida('2026-02-31'), false);
    assert.equal(dataValida('2026-04-31'), false);
    assert.equal(dataValida('2026-13-01'), false);
    assert.equal(dataValida('2026-00-10'), false);
    assert.equal(dataValida('23/12/2026'), false);
    assert.equal(dataValida('2026-1-5'), false);
    assert.equal(dataValida(20261223), false);
  });

  it('valida horas HH:MM de 00:00 a 23:59', () => {
    for (const h of ['00:00', '09:05', '23:59']) assert.equal(horaValida(h), true, h);
    for (const h of ['24:00', '12:60', '9:00', '09h', '', null]) assert.equal(horaValida(h), false, String(h));
  });

  it('último dia do mês, inclusive fevereiro bissexto', () => {
    assert.equal(ultimoDiaDoMes(2026, 2), 28);
    assert.equal(ultimoDiaDoMes(2028, 2), 29);
    assert.equal(ultimoDiaDoMes(2026, 4), 30);
    assert.equal(ultimoDiaDoMes(2026, 12), 31);
  });

  it('soma dias atravessando mês e ano', () => {
    assert.equal(somarDias('2026-12-31', 1), '2027-01-01');
    assert.equal(somarDias('2027-03-01', -1), '2027-02-28');
  });

  it('soma meses caindo no último dia do mês mais curto', () => {
    assert.equal(somarMeses('2027-01-31', 1), '2027-02-28');
    assert.equal(somarMeses('2027-02-28', 1, 31), '2027-03-31');
    assert.equal(somarMeses('2026-12-15', 1), '2027-01-15');
    assert.equal(somarMeses('2027-01-31', 3), '2027-04-30');
  });

  it('próximo dia útil pula o fim de semana', () => {
    assert.equal(diaDaSemana('2026-12-23'), 3); // quarta
    assert.equal(proximoDiaUtil('2026-12-23'), '2026-12-24');
    assert.equal(proximoDiaUtil('2026-12-25'), '2026-12-28'); // sexta → segunda
    assert.equal(proximoDiaUtil('2026-12-26'), '2026-12-28'); // sábado → segunda
  });

  it('soma minutos em momentos, atravessando o dia', () => {
    assert.equal(somarMinutos('2026-12-23T23:50', 15), '2026-12-24T00:05');
    assert.equal(somarMinutos('2026-12-24T00:10', -30), '2026-12-23T23:40');
  });

  it('formata um Date no fuso local', () => {
    const d = new Date(2026, 11, 3, 7, 5, 9);
    assert.equal(dataLocal(d), '2026-12-03');
    assert.equal(horaLocal(d), '07:05');
    assert.equal(momentoLocal(d), '2026-12-03T07:05');
    assert.equal(carimboLocal(d), '2026-12-03T07:05:09');
  });
});
