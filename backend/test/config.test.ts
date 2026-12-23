import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Ajustes } from '../../shared/tipos.js';
import type { INestApplication } from '@nestjs/common';
import { criarApp, escutar } from '../src/app.js';
import { AJUSTES_PADRAO, ConfigService, modeloGratis } from '../src/config/config.service.js';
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
    assert.deepEqual(r.corpo, { ...AJUSTES_PADRAO, temChave: false, usoIa: { hoje: 0, limite: 50 }, avisoAtalho: null });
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
      [{ tratamento: 'x'.repeat(41) }, /"tratamento" precisa ser um texto/],
      [{ modoEscuta: 'nunca' }, /"modoEscuta" precisa ser "sempre" ou "atalho"/],
      [{ microfone: 3 }, /"microfone" precisa ser um texto ou null/],
      [{ microfone: null }, /^$/],
      [{ vozLigada: 1 }, /"vozLigada" precisa ser true ou false/],
      [{ velocidade: 0.4 }, /"velocidade" precisa ser um número de 0.5 a 2/],
      [{ velocidade: '1' }, /"velocidade" precisa ser um número de 0.5 a 2/],
      [{ saudacao: null }, /"saudacao" precisa ser true ou false/],
      [{ atalho: 'J' }, /precisa de Ctrl, Alt ou a tecla Windows/],
      [{ atalho: 'Shift+J' }, /precisa de Ctrl, Alt ou a tecla Windows/],
      [{ atalho: 'Ctrl+Shift' }, /não pode ser usada em atalho/],
      [{ atalho: 'Ctrl+J+K' }, /mais de uma tecla comum/],
      [{ atalho: 'Ctrl+Ctrl+J' }, /modificador repetido/],
      [{ atalho: 'Ctrl+Shift+' }, /incompleto/],
      [{ atalho: '' }, /"atalho" precisa ser uma combinação de teclas/],
      [{ atalho: 'Ctrl+Alt+Space' }, /^$/],
      [{ atalho: 'F9' }, /^$/],
      [{ iniciarComWindows: 'sim' }, /"iniciarComWindows" precisa ser true ou false/],
      [{ boasVindasConcluidas: 0 }, /"boasVindasConcluidas" precisa ser true ou false/],
      [[], /Envie um objeto JSON/],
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

  it('aviso do atalho vem do processo principal, aparece na config e avisa por evento', async () => {
    let avisos = 0;
    eventos.on('config', () => avisos++);
    const config = app.get(ConfigService);
    config.definirAvisoAtalho('O atalho Ctrl+Shift+J já é usado por outro programa.');
    config.definirAvisoAtalho('O atalho Ctrl+Shift+J já é usado por outro programa.');
    assert.equal((await chamar('GET')).corpo.avisoAtalho, 'O atalho Ctrl+Shift+J já é usado por outro programa.');
    config.definirAvisoAtalho(null);
    assert.equal((await chamar('GET')).corpo.avisoAtalho, null);
    assert.equal(avisos, 2);
  });

  it('teste de voz fala com a voz ligada e explica quando ela está desligada', async () => {
    const testar = async () => {
      const r = await fetch(`${base}/api/voz/testar`, { method: 'POST', headers: { 'x-jarvis-token': TOKEN } });
      return { status: r.status, corpo: (await r.json()) as { ok: boolean; mensagem: string } };
    };
    // Sem modelos nos testes: vai pela voz do Windows (depois que a voz "carrega").
    await new Promise((fim) => setTimeout(fim, 20));
    const ligada = await testar();
    assert.equal(ligada.status, 200);
    assert.equal(ligada.corpo.ok, true);
    assert.match(ligada.corpo.mensagem, /voz do Windows/);
    await chamar('PATCH', { vozLigada: false });
    const desligada = await testar();
    assert.equal(desligada.corpo.ok, false);
    assert.match(desligada.corpo.mensagem, /A voz está desligada/);
    const semToken = await fetch(`${base}/api/voz/testar`, { method: 'POST' });
    assert.equal(semToken.status, 401);
  });
});

describe('ajustes sobrevivem ao reinício', () => {
  let pasta: string;
  beforeEach(async () => {
    pasta = await mkdtemp(path.join(tmpdir(), 'jarvis-config-'));
  });
  afterEach(async () => {
    await rm(pasta, { recursive: true, force: true });
  });

  it('todo ajuste gravado volta igual ao abrir de novo', async () => {
    const arquivoBanco = path.join(pasta, 'jarvis.db');
    const novos: Ajustes = {
      usarIa: false,
      modelo: 'meta-llama/llama-3.3-70b-instruct:free',
      modoEscuta: 'atalho',
      microfone: 'id-do-microfone-usb',
      vozLigada: false,
      velocidade: 1.35,
      tratamento: 'chefe',
      saudacao: false,
      atalho: 'Ctrl+Alt+K',
      iniciarComWindows: false,
      boasVindasConcluidas: true,
    };
    assert.deepEqual(Object.keys(novos).sort(), Object.keys(AJUSTES_PADRAO).sort(), 'o teste cobre todos os ajustes');

    const abrir = async () => {
      const app = await criarApp({ token: TOKEN, origens: [], arquivoBanco });
      return { app, base: `http://127.0.0.1:${await escutar(app)}` };
    };
    const pedir = async (base: string, metodo: string, corpo?: unknown) => {
      const r = await fetch(`${base}/api/config`, {
        method: metodo,
        headers: { 'x-jarvis-token': TOKEN, 'content-type': 'application/json' },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      assert.equal(r.status, 200);
      return (await r.json()) as Record<string, unknown>;
    };

    const primeira = await abrir();
    const inicial = await pedir(primeira.base, 'GET');
    assert.equal(inicial.boasVindasConcluidas, false, 'banco novo = primeira abertura');
    await pedir(primeira.base, 'PATCH', novos);
    await primeira.app.close();

    const segunda = await abrir();
    const lida = await pedir(segunda.base, 'GET');
    for (const [chave, valor] of Object.entries(novos)) assert.deepEqual(lida[chave], valor, chave);
    await segunda.app.close();
  });
});
