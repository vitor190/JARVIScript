// Banco SQLite via node:sqlite, com migrações controladas por PRAGMA user_version.
import { DatabaseSync } from 'node:sqlite';
import type { OnApplicationShutdown } from '@nestjs/common';

/** Chave de injeção do banco. */
export const BANCO = Symbol('BANCO');

/** Nome do arquivo dentro da pasta de dados do usuário (app.getPath('userData')). */
export const ARQUIVO_BANCO = 'jarvis.db';

/** Migrações em ordem. A posição + 1 é a versão que o banco passa a ter. Nunca altere uma já publicada. */
export const MIGRACOES: readonly string[] = [
  // 1: tarefas (com exclusão reversível), mensagens e config.
  `
  CREATE TABLE tarefas (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo      TEXT    NOT NULL,
    descricao   TEXT    NOT NULL DEFAULT '',
    data        TEXT,
    hora        TEXT,
    prioridade  TEXT    NOT NULL DEFAULT 'normal' CHECK (prioridade IN ('baixa', 'normal', 'alta')),
    repeticao   TEXT    NOT NULL DEFAULT 'nenhuma'
                CHECK (repeticao IN ('nenhuma', 'diaria', 'dias_uteis', 'semanal', 'mensal')),
    lembreteMin INTEGER,
    lembrarEm   TEXT,
    lembradoEm  TEXT,
    diaMensal   INTEGER,
    status      TEXT    NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'concluida')),
    criadaEm    TEXT    NOT NULL,
    concluidaEm TEXT,
    excluidaEm  TEXT
  );
  CREATE INDEX tarefas_data ON tarefas (data);
  CREATE INDEX tarefas_lembrarEm ON tarefas (lembrarEm);

  CREATE TABLE mensagens (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    autor TEXT NOT NULL,
    texto TEXT NOT NULL,
    fonte TEXT,
    em    TEXT NOT NULL
  );

  CREATE TABLE config (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );
  `,
];

export class Banco implements OnApplicationShutdown {
  readonly db: DatabaseSync;

  constructor(arquivo: string) {
    this.db = new DatabaseSync(arquivo);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    migrar(this.db);
  }

  get aberto(): boolean {
    return this.db.isOpen;
  }

  get versao(): number {
    return versaoDo(this.db);
  }

  /** Roda uma função dentro de uma transação. */
  transacao<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const resultado = fn();
      this.db.exec('COMMIT');
      return resultado;
    } catch (erro) {
      this.db.exec('ROLLBACK');
      throw erro;
    }
  }

  fechar(): void {
    if (this.db.isOpen) this.db.close();
  }

  /** O Nest chama ao fechar o app. */
  onApplicationShutdown(): void {
    this.fechar();
  }
}

function versaoDo(db: DatabaseSync): number {
  const linha = db.prepare('PRAGMA user_version').get() as { user_version: number };
  return linha.user_version;
}

/** Aplica, cada uma na sua transação, as migrações que o banco ainda não tem. */
export function migrar(db: DatabaseSync, migracoes: readonly string[] = MIGRACOES): void {
  const atual = versaoDo(db);
  if (atual > migracoes.length) {
    throw new Error(
      `O banco está na versão ${atual}, mais nova que este Jarvis (${migracoes.length}). Atualize o aplicativo.`,
    );
  }
  for (let versao = atual; versao < migracoes.length; versao++) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(migracoes[versao]!);
      db.exec(`PRAGMA user_version = ${versao + 1}`);
      db.exec('COMMIT');
    } catch (erro) {
      db.exec('ROLLBACK');
      throw erro;
    }
  }
}
