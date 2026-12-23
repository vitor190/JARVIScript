// Processo principal do Electron: instância única, token, backend, widget (ouve e fala), painel, bandeja,
// atalho global, iniciar com o Windows, notificações de lembrete e a chave da OpenRouter (cifrada com
// safeStorage num arquivo em userData, entregue ao backend por mensagem). Sair fecha o banco antes.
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
import { desligarAtalho, registrarAtalho, textoAvisoAtalho } from './atalho.js';
import type { SituacaoAtalho } from './atalho.js';
import { Bandeja } from './bandeja.js';
import { lerAmbienteDev } from './ambienteDev.js';
import { abertoPeloWindows, aplicarInicioComWindows } from './inicioWindows.js';
import { Widget } from './widget.js';
import { randomBytes } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ESQUEMA = 'app';
const ORIGEM_APP = `${ESQUEMA}://jarvis`;
const URL_DEV = process.env.VITE_DEV_SERVER_URL;
const TEMPO_MAXIMO_BACKEND_MS = 20_000;
/**
 * O mesmo `appId` do instalador: o Windows mostra o nome do app na notificação. No desenvolvimento, um id à parte:
 * senão o Windows guarda o ícone do electron.exe para esse id e o mostra na barra de tarefas do app instalado.
 */
const ID_APP = app.isPackaged ? 'br.vitor.jarvisscript' : 'br.vitor.jarvisscript.dev';
/** Só no `npm run dev`: backend/.env (pasta de dados, chave e modelo da IA). Instalado, nunca é lido. */
const AMBIENTE_DEV = app.isPackaged ? null : lerAmbienteDev(app.getAppPath());
// Antes da instância única: dados de desenvolvimento ficam longe dos do uso real.
if (AMBIENTE_DEV?.pastaDados) app.setPath('userData', AMBIENTE_DEV.pastaDados);

/** Arquivo com a chave da OpenRouter cifrada (DPAPI do Windows, via safeStorage). */
const ARQUIVO_CHAVE = 'chave-openrouter.bin';
/** Posição do anel na tela. */
const ARQUIVO_WIDGET = 'widget.json';
/** Tempo para o backend fechar o banco ao sair; depois disso ele é encerrado à força. */
const TEMPO_MAXIMO_ENCERRAR_MS = 3_000;

interface Conexao {
  endereco: string;
  token: string;
}

let painel: BrowserWindow | null = null;
let widget: Widget | null = null;
let bandeja: Bandeja | null = null;
let backend: UtilityProcess | null = null;
let saindo = false;
/** O backend já fechou o banco: o app pode terminar de sair. */
let podeSair = false;
let avisouQueContinua = false;
/** Últimos ajustes aplicados aqui (atalho e iniciar com o Windows), vindos do backend. */
const ajustesAplicados: { atalho: string | null; iniciarComWindows: boolean | null } = { atalho: null, iniciarComWindows: null };
let situacaoAtalho: SituacaoAtalho | null = null;
/** Último estado da conversa vindo do backend (pode chegar antes de a bandeja existir). */
let ultimoEstado = { estado: 'carregando', detalhe: 'carregando' };
/** Janelas e bandeja já criadas (o fim de `iniciar`). */
let iniciado = false;
/** As boas-vindas ainda não foram feitas: o painel abre mesmo com `--oculto`. */
let boasVindasPendentes = false;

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
// A voz toca sem precisar de um clique antes (saudação, lembretes), em qualquer janela.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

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

  backend?.postMessage({ tipo: 'chave', chave: AMBIENTE_DEV?.chave ?? (await lerChave()) });

  const urlTela = URL_DEV ?? `${ORIGEM_APP}/`;
  bandeja = new Bandeja(path.join(app.getAppPath(), 'icones', 'bandeja.png'), {
    abrirPainel: () => mostrarPainel(),
    falar: () => comando({ tipo: 'ativar' }),
    silenciar: (valor) => comando({ tipo: 'mudo', valor }),
    sair: () => app.quit(),
  });
  // O backend já pode ter mandado o estado e os ajustes antes de a bandeja existir.
  bandeja.atualizar({ ...ultimoEstado, ...situacaoNaBandeja() });
  widget = new Widget({
    url: new URL('?janela=widget', urlTela).toString(),
    preload: caminhoPreload(),
    arquivoPosicao: path.join(app.getPath('userData'), ARQUIVO_WIDGET),
    conferirOrigem,
    abrirPainel: () => mostrarPainel(),
    mostrarMenu: (janela) => bandeja?.mostrarMenuEm(janela),
  });
  widget.abrir();

  // Aberto pela inicialização do Windows: só o widget e a bandeja; o painel abre quando pedido.
  // Exceção: na primeira abertura (boas-vindas por fazer), o painel abre de qualquer jeito.
  iniciado = true;
  if (!abertoPeloWindows() || boasVindasPendentes) abrirPainel();
}

/** Bandeja e atalho mandam ao backend as mesmas mensagens que uma janela manda pelo /ws. */
function comando(mensagem: { tipo: 'ativar' } | { tipo: 'mudo'; valor: boolean }): void {
  backend?.postMessage({ tipo: 'comando', mensagem });
}

/** Ajustes que o processo principal aplica: atalho global e iniciar com o Windows. */
function aplicarAjustes(msg: { atalho?: unknown; iniciarComWindows?: unknown; boasVindasConcluidas?: unknown }): void {
  if (saindo) return;
  // Só na primeira mensagem: fechar o painel durante as boas-vindas não faz ele reabrir sozinho.
  if (ajustesAplicados.atalho === null && msg.boasVindasConcluidas === false) {
    boasVindasPendentes = true;
    if (iniciado) mostrarPainel();
  }
  if (typeof msg.atalho === 'string' && msg.atalho !== ajustesAplicados.atalho) {
    ajustesAplicados.atalho = msg.atalho;
    situacaoAtalho = registrarAtalho(msg.atalho, () => comando({ tipo: 'ativar' }));
    bandeja?.atualizar(situacaoNaBandeja());
    const aviso = textoAvisoAtalho(situacaoAtalho);
    // Ajustes mostra o aviso também (o backend guarda e avisa a tela com o evento `config`).
    backend?.postMessage({ tipo: 'atalho', aviso });
    if (aviso) {
      console.error('[jarvis]', aviso);
      notificar({ title: 'Atalho do Jarvis indisponível', body: aviso });
    }
  }
  if (typeof msg.iniciarComWindows === 'boolean' && msg.iniciarComWindows !== ajustesAplicados.iniciarComWindows) {
    ajustesAplicados.iniciarComWindows = msg.iniciarComWindows;
    aplicarInicioComWindows(msg.iniciarComWindows);
  }
}

function situacaoNaBandeja(): { atalho: string; avisoAtalho: string | null } {
  return { atalho: situacaoAtalho?.atalho ?? '', avisoAtalho: situacaoAtalho ? textoAvisoAtalho(situacaoAtalho) : null };
}

function caminhoPreload(): string {
  return path.join(app.getAppPath(), 'dist', 'electron', 'preload.cjs');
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

    processo.on('message', (msg: { tipo: string; porta?: number; motivo?: string; estado?: unknown; detalhe?: unknown }) => {
      if (msg.tipo === 'lembrete') {
        mostrarLembrete(msg as unknown as MensagemLembrete);
      } else if (msg.tipo === 'estado' && typeof msg.estado === 'string' && typeof msg.detalhe === 'string') {
        ultimoEstado = { estado: msg.estado, detalhe: msg.detalhe };
        bandeja?.atualizar(ultimoEstado);
      } else if (msg.tipo === 'ajustes') {
        aplicarAjustes(msg as { atalho?: unknown; iniciarComWindows?: unknown; boasVindasConcluidas?: unknown });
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
      modeloFixo: AMBIENTE_DEV?.modelo ?? null,
    });
  });
}

/** Modelos de voz: no dev, modelos/ do projeto; instalado, em resources/modelos (extraResources do pacote). */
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
    icon: path.join(app.getAppPath(), 'icones', 'icone.ico'),
    backgroundColor: '#14201F',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: caminhoPreload(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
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
    body: 'Ele segue no anel da tela e no ícone da bandeja, ouvindo e lembrando. Clique duas vezes no anel para abrir o painel; para encerrar, use "Sair do Jarvis" no ícone da bandeja.',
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

/** Pede ao backend para fechar o banco e sair; se ele não sair a tempo, encerra à força. */
function encerrarBackend(): Promise<void> {
  const processo = backend;
  if (!processo) return Promise.resolve();
  return new Promise((resolver) => {
    const limite = setTimeout(() => {
      console.error('[jarvis] O backend demorou para fechar: encerrando à força.');
      processo.kill();
      resolver();
    }, TEMPO_MAXIMO_ENCERRAR_MS);
    processo.once('exit', () => {
      clearTimeout(limite);
      resolver();
    });
    processo.postMessage({ tipo: 'encerrar' });
  });
}

function falhar(mensagem: string, erro: unknown): void {
  console.error('[jarvis]', mensagem, erro);
  if (app.isReady()) dialog.showErrorBox('Jarvis Script', mensagem);
  app.quit();
}

// Fechar o painel não encerra o app: ele segue no widget e na bandeja.
app.on('window-all-closed', () => {
  if (saindo) app.quit();
});

// Sair (bandeja, menu do widget, erro): solta o atalho, fecha as janelas e espera o backend fechar o banco.
app.on('before-quit', (evento) => {
  saindo = true;
  if (podeSair) return;
  evento.preventDefault();
  desligarAtalho();
  bandeja?.destruir();
  bandeja = null;
  widget?.fechar();
  void encerrarBackend().finally(() => {
    podeSair = true;
    app.quit();
  });
});
