// Ponto de entrada do backend, rodando num utilityProcess do Electron.
// Recebe o token pelo canal com o processo principal e responde com a porta.
// Depois, manda ao processo principal os lembretes (notificação), o estado da conversa (bandeja) e os ajustes
// que ele aplica (atalho, iniciar com o Windows, abrir o painel para as boas-vindas); recebe dele a soneca, a chave da IA, os comandos da bandeja
// e do atalho (`ativar`, `mudo`), se o atalho foi registrado e o pedido de encerrar (fecha o banco antes de sair).
import type { Server } from 'node:http';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { criarApp, escutar } from './app.js';
import { ChaveIa } from './assistente/chave.js';
import { modeloGratis } from './assistente/openrouter.js';
import { ARQUIVO_BANCO, BANCO } from './banco/banco.js';
import type { Banco } from './banco/banco.js';
import { ConfigService } from './config/config.service.js';
import { EventosJarvis } from './eventos.js';
import { LembretesService } from './lembretes/lembretes.service.js';
import { lerMensagemJanela } from './ws/gateway.js';

interface MensagemIniciar {
  tipo: 'iniciar';
  token: string;
  origens: string[];
  /** app.getPath('userData'): onde fica o banco. */
  pastaDados: string;
  /** Pasta dos modelos de voz (no dev, modelos/ do projeto). */
  pastaModelos?: string;
  /** Só no `npm run dev` (OPENROUTER_MODELO do backend/.env): modelo usado no lugar do de Ajustes. */
  modeloFixo?: string | null;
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

/** Bandeja ou atalho global: as mesmas mensagens que uma janela manda pelo /ws (só `ativar`, `mudo`, `parar`). */
interface MensagemComando {
  tipo: 'comando';
  mensagem: unknown;
}

/** Resultado do registro do atalho global no processo principal (null = registrado). */
interface MensagemAtalho {
  tipo: 'atalho';
  aviso: string | null;
}

/** O app vai fechar: fechar o banco (sem deixar -wal/-shm para trás) e sair. */
interface MensagemEncerrar {
  tipo: 'encerrar';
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
/** Eventos internos do backend (para os comandos da bandeja e do atalho). */
let eventosApp: EventosJarvis | null = null;

portaPai.on('message', async ({ data }) => {
  const msg = data as MensagemIniciar | MensagemAdiar | MensagemChave | MensagemComando | MensagemAtalho | MensagemEncerrar;
  if (msg?.tipo === 'adiar') return adiar(msg);
  if (msg?.tipo === 'atalho') return avisoAtalho(msg);
  if (msg?.tipo === 'chave') return definirChave(msg);
  if (msg?.tipo === 'comando') return comando(msg);
  if (msg?.tipo === 'encerrar') return encerrar();
  if (msg?.tipo !== 'iniciar' || iniciado) return;
  iniciado = true;
  try {
    const modeloFixo = typeof msg.modeloFixo === 'string' ? msg.modeloFixo : null;
    // Custo zero: um modelo pago no .env impede a abertura em vez de ser ignorado em silêncio.
    if (modeloFixo && !modeloGratis(modeloFixo)) {
      throw new Error(`OPENROUTER_MODELO="${modeloFixo}" no backend/.env não é grátis. Use "openrouter/free" ou um modelo terminado em ":free".`);
    }
    const eventos = new EventosJarvis();
    eventosApp = eventos;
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
    // A bandeja mostra o estado (e marca "Silenciar" quando ele está mudo).
    eventos.on('janelas', (evento) => {
      if (evento.tipo === 'estado') portaPai.postMessage({ tipo: 'estado', estado: evento.estado, detalhe: evento.detalhe });
    });
    const app = await criarApp({
      token: msg.token,
      origens: msg.origens,
      arquivoBanco: path.join(msg.pastaDados, ARQUIVO_BANCO),
      eventos,
      pastaModelos: typeof msg.pastaModelos === 'string' ? msg.pastaModelos : null,
      ia: { modeloFixo },
    });
    appIniciado = app;
    if (chavePendente) app.get(ChaveIa).definir(chavePendente);
    chavePendente = null;
    const porta = await escutar(app);
    portaPai.postMessage({ tipo: 'pronto', porta });
    const config = app.get(ConfigService);
    const mandarAjustes = () => {
      const { atalho, iniciarComWindows, boasVindasConcluidas } = config.ajustes();
      portaPai.postMessage({ tipo: 'ajustes', atalho, iniciarComWindows, boasVindasConcluidas });
    };
    eventos.on('config', mandarAjustes);
    mandarAjustes();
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

function avisoAtalho(msg: MensagemAtalho): void {
  if (!appIniciado) return;
  appIniciado.get(ConfigService).definirAvisoAtalho(typeof msg.aviso === 'string' ? msg.aviso.slice(0, 500) : null);
}

function definirChave(msg: MensagemChave): void {
  const chave = typeof msg.chave === 'string' ? msg.chave : null;
  if (!appIniciado) {
    chavePendente = chave;
    return;
  }
  appIniciado.get(ChaveIa).definir(chave);
}

function comando(msg: MensagemComando): void {
  if (!appIniciado || !eventosApp) return;
  const mensagem = lerMensagemJanela(JSON.stringify(msg.mensagem ?? null));
  if (mensagem?.tipo !== 'ativar' && mensagem?.tipo !== 'mudo' && mensagem?.tipo !== 'parar') return;
  eventosApp.emit('daJanela', mensagem);
}

let encerrando = false;

/** Tempo para os módulos se desligarem; depois disso o banco fecha do mesmo jeito. */
const TEMPO_FECHAR_APP_MS = 1_500;

/**
 * Fecha o app Nest e o banco (o SQLite grava o -wal no arquivo e apaga o -wal/-shm) e sai.
 * As conexões HTTP abertas (keep-alive da tela) caem antes, para o servidor não ficar esperando por elas.
 */
async function encerrar(): Promise<void> {
  if (encerrando) return;
  encerrando = true;
  const app = appIniciado;
  if (app) {
    let banco: Banco | null = null;
    try {
      banco = app.get<Banco>(BANCO);
      (app.getHttpServer() as Server).closeAllConnections();
      await Promise.race([app.close(), new Promise((r) => setTimeout(r, TEMPO_FECHAR_APP_MS))]);
    } catch (erro) {
      console.error('[backend] Erro ao encerrar:', erro);
    }
    try {
      banco?.fechar();
    } catch (erro) {
      console.error('[backend] Erro ao fechar o banco:', erro);
    }
  }
  process.exit(0);
}
