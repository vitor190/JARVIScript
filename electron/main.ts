// Processo principal do Electron: instância única, token, backend e painel.
import { app, BrowserWindow, dialog, ipcMain, net, protocol, session, utilityProcess } from 'electron';
import type { UtilityProcess } from 'electron';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ESQUEMA = 'app';
const ORIGEM_APP = `${ESQUEMA}://jarvis`;
const URL_DEV = process.env.VITE_DEV_SERVER_URL;
const TEMPO_MAXIMO_BACKEND_MS = 20_000;

interface Conexao {
  endereco: string;
  token: string;
}

let painel: BrowserWindow | null = null;
let backend: UtilityProcess | null = null;
let saindo = false;

// Instância única: a segunda abertura só foca a primeira.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!painel) return;
    if (painel.isMinimized()) painel.restore();
    painel.show();
    painel.focus();
  });

  protocol.registerSchemesAsPrivileged([
    { scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);

  app.whenReady().then(iniciar).catch((erro) => falhar('Não foi possível abrir o Jarvis.', erro));
}

async function iniciar(): Promise<void> {
  const token = randomBytes(32).toString('hex');
  const origemTela = URL_DEV ? origemDe(URL_DEV) : ORIGEM_APP;

  const porta = await iniciarBackend(token, origemTela);
  const conexao: Conexao = { endereco: `http://127.0.0.1:${porta}`, token };

  // Nenhuma permissão (câmera, microfone etc.) por enquanto.
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, responder) => responder(false));

  if (!URL_DEV) registrarProtocolo(porta);

  ipcMain.handle('jarvis:conexao', (evento) => {
    const url = evento.senderFrame?.url;
    if (!url || origemDe(url) !== origemTela) throw new Error('Origem não autorizada.');
    return conexao;
  });

  abrirPainel();
}

/**
 * Origem no formato esquema://host[:porta]. Não usa URL.origin porque, no Node,
 * ela vale "null" para esquemas próprios como app://.
 */
function origemDe(url: string): string {
  const { protocol, host } = new URL(url);
  return `${protocol}//${host}`;
}

function iniciarBackend(token: string, origemTela: string): Promise<number> {
  const caminho = path.join(app.getAppPath(), 'dist', 'backend', 'src', 'main.js');
  const processo = utilityProcess.fork(caminho, [], {
    serviceName: 'Jarvis Backend',
    stdio: 'inherit',
  });
  backend = processo;

  return new Promise((resolver, rejeitar) => {
    const limite = setTimeout(
      () => rejeitar(new Error('O backend demorou demais para responder.')),
      TEMPO_MAXIMO_BACKEND_MS,
    );

    processo.on('message', (msg: { tipo: string; porta?: number; motivo?: string }) => {
      if (msg.tipo === 'pronto' && typeof msg.porta === 'number') {
        clearTimeout(limite);
        resolver(msg.porta);
      } else if (msg.tipo === 'falhou') {
        clearTimeout(limite);
        rejeitar(new Error(msg.motivo ?? 'O backend falhou ao iniciar.'));
      }
    });

    processo.on('exit', (codigo) => {
      clearTimeout(limite);
      backend = null;
      if (saindo) return;
      const erro = new Error(`O backend parou (código ${codigo}).`);
      rejeitar(erro);
      falhar('O Jarvis perdeu o serviço interno e precisa ser aberto de novo.', erro);
    });

    processo.postMessage({
      tipo: 'iniciar',
      token,
      origens: [origemTela],
      pastaDados: app.getPath('userData'),
    });
  });
}

/** Serve a tela empacotada em app://jarvis/, com CSP que só libera o backend local. */
function registrarProtocolo(porta: number): void {
  const raiz = path.join(app.getAppPath(), 'dist', 'frontend');
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' http://127.0.0.1:${porta} ws://127.0.0.1:${porta}`,
  ].join('; ');

  protocol.handle(ESQUEMA, async (pedido) => {
    const { pathname } = new URL(pedido.url);
    const relativo = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
    const arquivo = path.normalize(path.join(raiz, relativo));
    if (!arquivo.startsWith(raiz + path.sep)) {
      return new Response('Não encontrado', { status: 404 });
    }
    const resposta = await net.fetch(pathToFileURL(arquivo).toString());
    const cabecalhos = new Headers(resposta.headers);
    cabecalhos.set('Content-Security-Policy', csp);
    return new Response(resposta.body, { status: resposta.status, headers: cabecalhos });
  });
}

function abrirPainel(): void {
  painel = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 720,
    minHeight: 480,
    title: 'Jarvis Script',
    backgroundColor: '#14201F',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(app.getAppPath(), 'dist', 'electron', 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  painel.once('ready-to-show', () => painel?.show());
  painel.on('closed', () => (painel = null));

  // A janela nunca navega para fora do app nem abre janelas novas.
  painel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  painel.webContents.on('will-navigate', (evento) => evento.preventDefault());

  void painel.loadURL(URL_DEV ?? `${ORIGEM_APP}/`);
}

function encerrarBackend(): void {
  if (backend) {
    backend.kill();
    backend = null;
  }
}

function falhar(mensagem: string, erro: unknown): void {
  console.error('[jarvis]', mensagem, erro);
  if (app.isReady()) dialog.showErrorBox('Jarvis Script', mensagem);
  app.quit();
}

// Por enquanto fechar o painel encerra o app (a bandeja chega na Tarefa 10).
app.on('window-all-closed', () => app.quit());

app.on('before-quit', () => {
  saindo = true;
  encerrarBackend();
});
