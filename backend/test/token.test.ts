import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { INestApplication } from '@nestjs/common';
import { criarApp, escutar } from '../src/app.js';

const TOKEN = 'token-de-teste-1234567890';

describe('token da API', () => {
  let app: INestApplication;
  let base: string;

  before(async () => {
    app = await criarApp({ token: TOKEN, origens: [], arquivoBanco: ':memory:' });
    const porta = await escutar(app);
    base = `http://127.0.0.1:${porta}`;
  });

  after(async () => {
    await app.close();
  });

  it('recusa chamada sem token com 401', async () => {
    const resposta = await fetch(`${base}/api/saude`);
    assert.equal(resposta.status, 401);
  });

  it('recusa token errado com 401', async () => {
    const resposta = await fetch(`${base}/api/saude`, {
      headers: { 'x-jarvis-token': 'token-de-teste-0000000000' },
    });
    assert.equal(resposta.status, 401);
  });

  it('aceita o token certo e responde "Jarvis no ar"', async () => {
    const resposta = await fetch(`${base}/api/saude`, {
      headers: { 'x-jarvis-token': TOKEN },
    });
    assert.equal(resposta.status, 200);
    assert.deepEqual(await resposta.json(), { mensagem: 'Jarvis no ar' });
  });

  it('escuta só em 127.0.0.1', () => {
    const endereco = app.getHttpServer().address();
    assert.equal(endereco.address, '127.0.0.1');
  });
});
