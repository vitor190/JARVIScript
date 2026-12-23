// Ponto de entrada do backend, rodando num utilityProcess do Electron.
// Recebe o token pelo canal com o processo principal e responde com a porta.
import path from 'node:path';
import { criarApp, escutar } from './app.js';
import { ARQUIVO_BANCO } from './banco/banco.js';

interface MensagemIniciar {
  tipo: 'iniciar';
  token: string;
  origens: string[];
  /** app.getPath('userData'): onde fica o banco. */
  pastaDados: string;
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

portaPai.on('message', async ({ data }) => {
  const msg = data as MensagemIniciar;
  if (msg?.tipo !== 'iniciar' || iniciado) return;
  iniciado = true;
  try {
    const app = await criarApp({
      token: msg.token,
      origens: msg.origens,
      arquivoBanco: path.join(msg.pastaDados, ARQUIVO_BANCO),
    });
    const porta = await escutar(app);
    portaPai.postMessage({ tipo: 'pronto', porta });
  } catch (erro) {
    portaPai.postMessage({ tipo: 'falhou', motivo: String(erro) });
    process.exit(1);
  }
});
