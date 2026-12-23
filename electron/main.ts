// Processo principal do Electron: instância única, token, backend, painel, notificações de lembrete
// e a chave da OpenRouter (cifrada com safeStorage num arquivo em userData, entregue ao backend por mensagem).
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  Notification,
  protocol,
  safeStorage,
  session,
  utilityProcess,
} from 'electron';
import type { NotificationConstructorOptions, UtilityProcess } from 'electron';
import { randomBytes } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ESQUEMA = 'app';
const ORIGEM_APP = `${ESQUEMA}://jarvis`;
const URL_DEV = process.env.VITE_DEV_SERVER_URL;
const TEMPO_MAXIMO_BACKEND_MS = 20_000;
/** O mesmo `appId` do instalador: o Windows mostra o nome do app na notificação. */
const ID_APP = 'br.vitor.jarvisscript';

/** Arquivo com a chave da OpenRouter cifrada (DPAPI do Windows, via safeStorage). */
const ARQUIVO_CHAVE = 'chave-openrouter.bin';

interface Conexao {
  endereco: string;
  token: string;
}

let painel: BrowserWindow | null = null;
let backend: UtilityProcess | null = null;
let saindo = false;
let avisouQueContinua = false;

/** Lembrete vindo do backend (ver backend/src/main.ts). */
interface MensagemLembrete {
  tipo: 'lembrete';
  ids: number[];
  titulo: string;
  corpo: string;
  perdidos: boolean;
}

/** Notificações vivas: sem referência, o coletor de lixo some com elas e os cliques se perdem. */
const notificacoes = new Set<Notification>();

// Nome do app nas notificações do Windows. Precisa vir antes de qualquer janela ou notificação.
app.setAppUserModelId(ID_APP);

// Instância única: a segunda abertura só foca a primeira.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Abrir o app de novo (atalho, menu Iniciar) mostra o painel escondido.
  app.on('second-instance', () => mostrarPainel());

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

  // Só o microfone, e só para a tela do próprio app. Câmera, tela, notificações do navegador etc.: negadas.
  const daTela = (url: string | undefined) => {
    try {
      return !!url && origemDe(url) === origemTela;
    } catch {
      return false;
    }
  };
  session.defaultSession.setPermissionRequestHandler((_wc, permissao, responder, detalhes) => {
    const tipos = 'mediaTypes' in detalhes ? (detalhes.mediaTypes ?? []) : [];
    responder(permissao === 'media' && daTela(detalhes.requestingUrl) && tipos.length > 0 && tipos.every((t) => t === 'audio'));
  });
  session.defaultSession.setPermissionCheckHandler(
    (_wc, permissao, origem, detalhes) => permissao === 'media' && daTela(origem) && detalhes.mediaType === 'audio',
  );

  if (!URL_DEV) registrarProtocolo(porta);

  const conferirOrigem = (url: string | undefined) => {
    if (!url || origemDe(url) !== origemTela) throw new Error('Origem não autorizada.');
  };
  ipcMain.handle('jarvis:conexao', (evento) => {
    conferirOrigem(evento.senderFrame?.url);
    return conexao;
  });
  // Até a bandeja (Tarefa 10), o botão "Sair" do painel é o jeito de encerrar o app.
  ipcMain.handle('jarvis:sair', (evento) => {
    conferirOrigem(evento.senderFrame?.url);
    app.quit();
  });
  // A chave vem da tela uma vez, é cifrada aqui e vai ao backend. Nunca volta para a tela.
  ipcMain.handle('jarvis:salvarChave', (evento, chave: unknown) => {
    conferirOrigem(evento.senderFrame?.url);
    return salvarChave(chave);
  });
  ipcMain.handle('jarvis:apagarChave', async (evento) => {
    conferirOrigem(evento.senderFrame?.url);
    await rm(caminhoChave(), { force: true });
    backend?.postMessage({ tipo: 'chave', chave: null });
    return { ok: true };
  });

  backend?.postMessage({ tipo: 'chave', chave: await lerChave() });

  abrirPainel();
}

function caminhoChave(): string {
  return path.join(app.getPath('userData'), ARQUIVO_CHAVE);
}

/** Lê e decifra a chave guardada; null se não houver ou não der para decifrar. */
async function lerChave(): Promise<string | null> {
  try {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return null;
    const { result } = await safeStorage.decryptStringAsync(await readFile(caminhoChave()));
    return result || null;
  } catch {
    return null;
  }
}

async function salvarChave(entrada: unknown): Promise<{ ok: boolean; mensagem?: string }> {
  const chave = typeof entrada === 'string' ? entrada.trim() : '';
  if (chave.length < 10 || chave.length > 300 || /\s/.test(chave)) {
    return { ok: false, mensagem: 'Isso não parece uma chave da OpenRouter (ela começa com "sk-or-" e não tem espaços).' };
  }
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    return { ok: false, mensagem: 'O Windows não liberou a criptografia para guardar a chave com segurança.' };
  }
  try {
    await writeFile(caminhoChave(), await safeStorage.encryptStringAsync(chave));
  } catch {
    return { ok: false, mensagem: 'Não consegui gravar a chave na pasta do Jarvis.' };
  }
  backend?.postMessage({ tipo: 'chave', chave });
  return { ok: true };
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
      if (msg.tipo === 'lembrete') {
        mostrarLembrete(msg as unknown as MensagemLembrete);
      } else if (msg.tipo === 'pronto' && typeof msg.porta === 'number') {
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
      pastaModelos: pastaModelos(),
    });
  });
}

/** Modelos de voz: no dev, modelos/ do projeto; instalado, junto dos recursos do app (Tarefa 12). */
function pastaModelos(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'modelos') : path.join(app.getAppPath(), 'modelos');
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
      // A voz do Jarvis toca sem precisar de um clique antes (saudação ao abrir, lembretes).
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  painel.once('ready-to-show', () => painel?.show());
  painel.on('closed', () => (painel = null));
  // Fechar o painel só o esconde: o app segue vivo para os lembretes chegarem.
  painel.on('close', (evento) => {
    if (saindo) return;
    evento.preventDefault();
    painel?.hide();
    avisarQueContinua();
  });
  // Desligar ou sair do Windows encerra de verdade.
  painel.on('session-end', () => {
    saindo = true;
  });

  // A janela nunca navega para fora do app nem abre janelas novas.
  painel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  painel.webContents.on('will-navigate', (evento) => evento.preventDefault());

  void painel.loadURL(URL_DEV ?? `${ORIGEM_APP}/`);
}

/** Mostra o painel (criando de novo, se preciso) e o traz para a frente. */
function mostrarPainel(): void {
  if (!app.isReady() || saindo) return;
  if (!painel) {
    if (backend) abrirPainel();
    return;
  }
  if (painel.isMinimized()) painel.restore();
  painel.show();
  painel.focus();
}

/** Na primeira vez que o painel é fechado, explica que o Jarvis continua rodando. */
function avisarQueContinua(): void {
  if (avisouQueContinua) return;
  avisouQueContinua = true;
  notificar({
    title: 'O Jarvis continua rodando',
    body: 'Os lembretes seguem chegando. Abra o Jarvis Script de novo para ver o painel; para encerrar, use "Sair" no painel.',
  });
}

/** Notificação do Windows do lembrete, com "Adiar 10 min" e clique que abre o painel. */
function mostrarLembrete(msg: MensagemLembrete): void {
  if (!Array.isArray(msg.ids) || msg.ids.length === 0) return;
  const notificacao = notificar(
    {
      title: msg.titulo,
      body: msg.corpo,
      actions: [{ type: 'button', text: 'Adiar 10 min' }],
      timeoutType: 'never',
    },
    (n) =>
      n.on('action', () => {
        backend?.postMessage({ tipo: 'adiar', ids: msg.ids });
        n.close();
      }),
  );
  if (!notificacao) console.error('[jarvis] Notificações não são suportadas aqui. Lembrete:', msg.titulo);
}

function notificar(
  opcoes: NotificationConstructorOptions,
  preparar?: (n: Notification) => void,
): Notification | null {
  if (!Notification.isSupported()) return null;
  const n = new Notification(opcoes);
  notificacoes.add(n);
  n.on('click', () => mostrarPainel());
  n.on('close', () => notificacoes.delete(n));
  n.on('failed', (_e, erro) => {
    notificacoes.delete(n);
    console.error('[jarvis] A notificação falhou:', erro);
  });
  preparar?.(n);
  n.show();
  return n;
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

// Fechar o painel não encerra o app (ele é escondido); a bandeja chega na Tarefa 10.
app.on('window-all-closed', () => {
  if (saindo) app.quit();
});

app.on('before-quit', () => {
  saindo = true;
  encerrarBackend();
});
