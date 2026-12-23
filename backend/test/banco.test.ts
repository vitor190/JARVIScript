import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Banco, MIGRACOES, migrar } from '../src/banco/banco.js';

const pasta = mkdtempSync(path.join(tmpdir(), 'jarvis-banco-'));
after(() => rmSync(pasta, { recursive: true, force: true }));

describe('banco', () => {
  it('migração 1 cria tarefas (com excluidaEm), mensagens e config; user_version = 1', () => {
    const banco = new Banco(':memory:');
    assert.equal(banco.versao, MIGRACOES.length);
    assert.equal(banco.versao, 1);
    const tabelas = (banco.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
      name: string;
    }[]).map((t) => t.name);
    for (const t of ['config', 'mensagens', 'tarefas']) assert.ok(tabelas.includes(t), t);
    const colunas = (banco.db.prepare('PRAGMA table_info(tarefas)').all() as { name: string }[]).map((c) => c.name);
    assert.ok(colunas.includes('excluidaEm'));
    banco.fechar();
  });

  it('aplica só as migrações que faltam e não repete as já feitas', () => {
    const db = new DatabaseSync(':memory:');
    const lista = ['CREATE TABLE a (x)', 'CREATE TABLE b (y)'];
    migrar(db, lista.slice(0, 1));
    assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 1);
    migrar(db, lista); // não recria "a", senão daria erro
    assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 2);
    db.close();
  });

  it('migração que falha volta atrás e não muda a versão', () => {
    const db = new DatabaseSync(':memory:');
    assert.throws(() => migrar(db, ['CREATE TABLE ok (x); ISTO NÃO É SQL']));
    assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 0);
    db.close();
  });

  it('recusa banco de versão mais nova que o app', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('PRAGMA user_version = 99');
    assert.throws(() => migrar(db), /mais nova/);
    db.close();
  });

  it('os dados continuam lá depois de fechar e reabrir o arquivo', () => {
    const arquivo = path.join(pasta, 'jarvis.db');
    const primeiro = new Banco(arquivo);
    primeiro.db
      .prepare("INSERT INTO tarefas (titulo, criadaEm) VALUES ('Persistir', '2026-12-23T14:00:00')")
      .run();
    primeiro.fechar();
    assert.equal(primeiro.aberto, false);

    const segundo = new Banco(arquivo);
    assert.equal(segundo.versao, 1);
    const linha = segundo.db.prepare('SELECT titulo FROM tarefas').get() as { titulo: string };
    assert.equal(linha.titulo, 'Persistir');
    segundo.fechar();
  });
});
