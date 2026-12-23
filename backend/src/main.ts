// Ponto de entrada do backend, rodando num utilityProcess do Electron.
// Recebe o token pelo canal com o processo principal e responde com a porta.
// Depois, manda os lembretes ao processo principal (notificação) e recebe dele a soneca e a chave da IA.
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { criarApp, escutar } from './app.js';
import { ChaveIa } from './assistente/chave.js';
import { ARQUIVO_BANCO } from './banco/banco.js';
import { EventosJarvis } from './eventos.js';
import { LembretesService } from './lembretes/lembretes.service.js';

interface MensagemIniciar {
  tipo: 'iniciar';
  token: string;
  origens: string[];
  /** app.getPath('userData'): onde fica o banco. */
  pastaDados: string;
  /** Pasta dos modelos de voz (no dev, modelos/ do projeto). */
  pastaModelos?: string;
}

/** O usuário clicou em "Adiar 10 min" na notificação. */
interface MensagemAdiar {
  tipo: 'adiar';
  ids: number[];
}

/** Chave da OpenRouter, já decifrada pelo processo principal (null = apagada). Só fica na memória. */
interface MensagemChave {
  tipo: 'chave';
  chave: string | null;
}

interface PortaPai {
  on(evento: 'message', ouvinte: (e: { data: unknown }) => void): void;
  postMessage(mensagem: unknown): void;
}

const portaPai = (process as unknown as { parentPort?: PortaPai }).parentPort;

if (!portaPai) {
  console.error('[backend] Este processo precisa ser iniciado pelo Electron (utilityProcess).');
  process.exit(1);
}

let iniciado = false;
let appIniciado: INestApplication | null = null;
/** Chave que chegou antes de o app ficar pronto. */
let chavePendente: string | null = null;

portaPai.on('message', async ({ data }) => {
  const msg = data as MensagemIniciar | MensagemAdiar | MensagemChave;
  if (msg?.tipo === 'adiar') return adiar(msg);
  if (msg?.tipo === 'chave') return definirChave(msg);
  if (msg?.tipo !== 'iniciar' || iniciado) return;
  iniciado = true;
  try {
    const eventos = new EventosJarvis();
    // Assinado antes de criar o app: os perdidos são avisados já na abertura.
    eventos.on('lembrete', (aviso) =>
      portaPai.postMessage({
        tipo: 'lembrete',
        ids: aviso.tarefas.map((t) => t.id),
        titulo: aviso.titulo,
        corpo: aviso.corpo,
        perdidos: aviso.perdidos,
      }),
    );
    const app = await criarApp({
      token: msg.token,
      origens: msg.origens,
      arquivoBanco: path.join(msg.pastaDados, ARQUIVO_BANCO),
      eventos,
      pastaModelos: typeof msg.pastaModelos === 'string' ? msg.pastaModelos : null,
    });
    appIniciado = app;
    if (chavePendente) app.get(ChaveIa).definir(chavePendente);
    chavePendente = null;
    const porta = await escutar(app);
    portaPai.postMessage({ tipo: 'pronto', porta });
  } catch (erro) {
    portaPai.postMessage({ tipo: 'falhou', motivo: String(erro) });
    process.exit(1);
  }
});

function adiar(msg: MensagemAdiar): void {
  if (!appIniciado || !Array.isArray(msg.ids)) return;
  const ids = msg.ids.filter((id) => Number.isInteger(id));
  try {
    appIniciado.get(LembretesService).adiar(ids);
  } catch (erro) {
    console.error('[backend] Não consegui adiar o lembrete:', erro);
  }
}

function definirChave(msg: MensagemChave): void {
  const chave = typeof msg.chave === 'string' ? msg.chave : null;
  if (!appIniciado) {
    chavePendente = chave;
    return;
  }
  appIniciado.get(ChaveIa).definir(chave);
}
