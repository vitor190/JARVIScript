import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { CABECALHO_TOKEN } from './seguranca/token.js';

export interface OpcoesApp {
  /** Token aleatório gerado pelo Electron a cada abertura. */
  token: string;
  /** Origens da tela autorizadas a chamar a API (CORS). */
  origens: string[];
}

/** Cria o app Nest (ainda sem escutar porta). */
export async function criarApp({ token, origens }: OpcoesApp): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.com(token), {
    logger: ['error', 'warn'],
  });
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
