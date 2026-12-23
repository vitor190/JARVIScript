import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { OPCOES_IA_PADRAO } from './assistente/openrouter.js';
import type { OpcoesIa } from './assistente/openrouter.js';
import { Banco } from './banco/banco.js';
import { EventosJarvis } from './eventos.js';
import { relogioDoSistema } from './relogio.js';
import type { Relogio } from './relogio.js';
import { CABECALHO_TOKEN } from './seguranca/token.js';

export interface OpcoesApp {
  /** Token aleatório gerado pelo Electron a cada abertura. */
  token: string;
  /** Origens da tela autorizadas a chamar a API (CORS) e a abrir o /ws. */
  origens: string[];
  /** Caminho do arquivo SQLite (ou ':memory:'). */
  arquivoBanco: string;
  /** Relógio; nos testes, um RelogioControlavel. */
  relogio?: Relogio;
  /** Eventos internos; nos testes, para escutar "tarefas mudaram". */
  eventos?: EventosJarvis;
  /** Cliente da OpenRouter; nos testes, endereço de um servidor simulado e limite de tempo curto. */
  ia?: Partial<OpcoesIa>;
  /** Pasta dos modelos de voz (modelos/). Sem ela (padrão nos testes), a janela fala com a voz do Windows. */
  pastaModelos?: string | null;
}

/** Cria o app Nest (ainda sem escutar porta). O banco fecha junto com `app.close()`. */
export async function criarApp({
  token,
  origens,
  arquivoBanco,
  relogio = relogioDoSistema,
  eventos = new EventosJarvis(),
  ia,
  pastaModelos = null,
}: OpcoesApp): Promise<INestApplication> {
  const banco = new Banco(arquivoBanco);
  let app: INestApplication;
  try {
    app = await NestFactory.create(AppModule.com({ token, origens, banco, relogio, eventos, opcoesIa: { ...OPCOES_IA_PADRAO, ...ia }, pastaModelos }), {
      logger: ['error', 'warn'],
    });
  } catch (erro) {
    banco.fechar();
    throw erro;
  }
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: origens,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['content-type', CABECALHO_TOKEN],
  });
  return app;
}

/** Escuta só em 127.0.0.1, numa porta livre escolhida pelo sistema. Devolve a porta. */
export async function escutar(app: INestApplication): Promise<number> {
  await app.listen(0, '127.0.0.1');
  const endereco = app.getHttpServer().address();
  if (endereco === null || typeof endereco === 'string') {
    throw new Error('Não foi possível descobrir a porta do servidor.');
  }
  return endereco.port;
}
