import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { INestApplication } from '@nestjs/common';
import { criarApp, escutar } from '../src/app.js';
import { AJUSTES_PADRAO, modeloGratis } from '../src/config/config.service.js';
import { EventosJarvis } from '../src/eventos.js';

const TOKEN = 'token-de-teste-config-123';

describe('API de config', () => {
  let app: INestApplication;
  let eventos: EventosJarvis;
  let base: string;

  const chamar = async (metodo: string, corpo?: unknown) => {
    const r = await fetch(`${base}/api/config`, {
      method: metodo,
      headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return { status: r.status, corpo: (await r.json()) as Record<string, unknown> };
  };

  beforeEach(async () => {
    eventos = new EventosJarvis();
    app = await criarApp({ token: TOKEN, origens: [], arquivoBanco: ':memory:', eventos });
    base = `http://127.0.0.1:${await escutar(app)}`;
  });
  afterEach(async () => {
    await app.close();
  });

  it('GET devolve os padrões, temChave e o uso da IA no dia', async () => {
    const r = await chamar('GET');
    assert.equal(r.status, 200);
    assert.deepEqual(r.corpo, { ...AJUSTES_PADRAO, temChave: false, usoIa: { hoje: 0, limite: 50 } });
  });

  it('PATCH altera só o que foi enviado e avisa por evento', async () => {
    let avisos = 0;
    eventos.on('config', () => avisos++);
    const r = await chamar('PATCH', { tratamento: 'chefe', velocidade: 1.25, modoEscuta: 'atalho' });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.tratamento, 'chefe');
    assert.equal(r.corpo.velocidade, 1.25);
    assert.equal(r.corpo.modoEscuta, 'atalho');
    assert.equal(r.corpo.usarIa, true);
    assert.equal((await chamar('GET')).corpo.tratamento, 'chefe');
    assert.equal(avisos, 1);
  });

  it('recusa modelo que não seja grátis, ajuste desconhecido e tipo errado', async () => {
    const casos: [unknown, RegExp][] = [
      [{ modelo: 'openai/gpt-4o' }, /Só são aceitos modelos grátis/],
      [{ modelo: 'meta-llama/llama-3.3-70b-instruct:free' }, /^$/],
      [{ chave: 'sk-123' }, /Ajuste desconhecido: "chave"/],
      [{ toString: 1 }, /Ajuste desconhecido/],
      [{ usarIa: 'sim' }, /"usarIa" precisa ser true ou false/],
      [{ velocidade: 5 }, /"velocidade" precisa ser um número de 0.5 a 2/],
      [{ tratamento: '' }, /"tratamento" precisa ser um texto/],
    ];
    for (const [corpo, mensagem] of casos) {
      const r = await chamar('PATCH', corpo);
      if (mensagem.source === '^$') {
        assert.equal(r.status, 200, JSON.stringify(corpo));
        continue;
      }
      assert.equal(r.status, 400, JSON.stringify(corpo));
      assert.match(String(r.corpo.message), mensagem);
    }
  });

  it('modeloGratis aceita só openrouter/free e *:free', () => {
    assert.equal(modeloGratis('openrouter/free'), true);
    assert.equal(modeloGratis('deepseek/deepseek-r1:free'), true);
    assert.equal(modeloGratis('deepseek/deepseek-r1'), false);
    assert.equal(modeloGratis('openrouter/auto'), false);
    assert.equal(modeloGratis(':free'), false);
  });
});
