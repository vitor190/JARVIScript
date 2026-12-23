// Janela do widget (seção 6): o anel de voz sem moldura, transparente, sempre no topo, fora da barra de
// tarefas e sem pegar o foco do teclado. É a janela que ouve o microfone e toca a voz, então funciona com o
// painel fechado. Arrastável; lembra a posição (widget.json em userData) e volta para a tela se o monitor sumir.
// Quando o balão abre, a janela cresce para o lado com espaço, sem tirar o anel do lugar.
import { BrowserWindow, ipcMain, screen } from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { layoutWidget, posicaoNaTela, TAMANHO_ANEL } from '../shared/widget.js';
import type { LayoutWidget, Ponto } from '../shared/widget.js';

export interface OpcoesWidget {
  /** Endereço da tela do widget (a mesma tela do painel, com `?janela=widget`). */
  url: string;
  preload: string;
  /** Arquivo onde a posição do anel fica guardada. */
  arquivoPosicao: string;
  /** Lança erro se a mensagem não veio da tela do próprio app. */
  conferirOrigem(url: string | undefined): void;
  abrirPainel(): void;
  mostrarMenu(janela: BrowserWindow): void;
}

type Balao = { largura: number; altura: number } | null;

/** Medidas do balão aceitas (a tela manda; o resto é ignorado). */
const BALAO_MAXIMO = { largura: 480, altura: 420 };

export class Widget {
  private janela: BrowserWindow | null = null;
  private anel: Ponto = { x: 0, y: 0 };
  private balao: Balao = null;
  private layout: LayoutWidget | null = null;
  private inicioArrasto: Ponto | null = null;
  private encerrado = false;

  constructor(private readonly opcoes: OpcoesWidget) {
    this.anel = this.posicaoValida(this.lerPosicao());

    ipcMain.handle('jarvis:widgetBalao', (evento, balao: unknown) => {
      this.conferir(evento);
      this.balao = lerBalao(balao);
      return this.aplicar();
    });
    ipcMain.on('jarvis:widgetArrastar', (evento, fase: unknown, dx: unknown, dy: unknown) => {
      if (!this.daJanela(evento)) return;
      this.arrastar(fase, dx, dy);
    });
    ipcMain.on('jarvis:widgetMenu', (evento) => {
      if (this.daJanela(evento) && this.janela) this.opcoes.mostrarMenu(this.janela);
    });
    ipcMain.on('jarvis:abrirPainel', (evento) => {
      if (this.daJanela(evento)) this.opcoes.abrirPainel();
    });

    // Monitor desligado, trocado ou com outra escala: o anel volta para uma área visível.
    const reposicionar = () => {
      this.anel = this.posicaoValida(this.anel);
      this.aplicar();
    };
    screen.on('display-removed', reposicionar);
    screen.on('display-added', reposicionar);
    screen.on('display-metrics-changed', reposicionar);
  }

  /** Cria a janela (ou a recria se a tela dela caiu). */
  abrir(): void {
    if (this.encerrado || this.janela) return;
    const { janela: limites } = layoutWidget(this.anel, this.areaDoAnel(), null);
    const janela = new BrowserWindow({
      ...limites,
      title: 'Jarvis Script · anel',
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      // Nunca pega o foco do teclado: clicar no anel não tira o cursor de onde o Vitor está digitando.
      focusable: false,
      show: false,
      webPreferences: {
        preload: this.opcoes.preload,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        // O microfone e a voz seguem no ritmo certo com a janela escondida atrás de outras.
        backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required',
      },
    });
    this.janela = janela;
    this.balao = null;
    this.layout = null;

    janela.once('ready-to-show', () => janela.showInactive());
    janela.on('closed', () => {
      if (this.janela === janela) this.janela = null;
    });
    // Se a tela do widget cair, ele volta sozinho (é ele quem ouve e fala).
    janela.webContents.on('render-process-gone', (_e, detalhes) => {
      console.error('[jarvis] A tela do widget caiu:', detalhes.reason);
      if (!janela.isDestroyed()) janela.destroy();
      if (this.janela === janela) this.janela = null;
      setTimeout(() => this.abrir(), 1000);
    });
    janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    janela.webContents.on('will-navigate', (evento) => evento.preventDefault());
    void janela.loadURL(this.opcoes.url);
  }

  /** Fecha de vez (ao sair do app). */
  fechar(): void {
    this.encerrado = true;
    if (this.janela && !this.janela.isDestroyed()) this.janela.destroy();
    this.janela = null;
  }

  private daJanela(evento: IpcMainEvent | IpcMainInvokeEvent): boolean {
    try {
      this.conferir(evento);
      return true;
    } catch {
      return false;
    }
  }

  private conferir(evento: IpcMainEvent | IpcMainInvokeEvent): void {
    this.opcoes.conferirOrigem(evento.senderFrame?.url);
    if (!this.janela || evento.sender !== this.janela.webContents) throw new Error('Só a janela do widget.');
  }

  private arrastar(fase: unknown, dx: unknown, dy: unknown): void {
    if (fase === 'inicio') {
      this.inicioArrasto = { ...this.anel };
    } else if (fase === 'mover' && this.inicioArrasto && typeof dx === 'number' && typeof dy === 'number') {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      this.anel = { x: Math.round(this.inicioArrasto.x + dx), y: Math.round(this.inicioArrasto.y + dy) };
      this.aplicar();
    } else if (fase === 'fim' && this.inicioArrasto) {
      this.inicioArrasto = null;
      this.anel = this.posicaoValida(this.anel);
      this.aplicar();
      this.salvarPosicao();
    }
  }

  /** Põe a janela no lugar (anel + balão) e avisa a tela de que lado o balão abre. */
  private aplicar(): LayoutWidget {
    const layout = layoutWidget(this.anel, this.areaDoAnel(), this.balao);
    const janela = this.janela;
    if (janela && !janela.isDestroyed()) {
      janela.setBounds(layout.janela);
      if (!this.layout || this.layout.lado !== layout.lado || this.layout.vertical !== layout.vertical) {
        janela.webContents.send('jarvis:widgetLayout', { lado: layout.lado, vertical: layout.vertical });
      }
    }
    this.layout = layout;
    return layout;
  }

  private areaDoAnel() {
    return screen.getDisplayMatching({ ...this.anel, width: TAMANHO_ANEL, height: TAMANHO_ANEL }).workArea;
  }

  private posicaoValida(salva: Ponto | null): Ponto {
    const areas = screen.getAllDisplays().map((d) => d.workArea);
    return posicaoNaTela(salva, areas, screen.getPrimaryDisplay().workArea);
  }

  private lerPosicao(): Ponto | null {
    try {
      const dados = JSON.parse(readFileSync(this.opcoes.arquivoPosicao, 'utf8')) as { x?: unknown; y?: unknown };
      if (typeof dados.x === 'number' && typeof dados.y === 'number') return { x: dados.x, y: dados.y };
    } catch {
      // primeira abertura ou arquivo estragado: posição padrão
    }
    return null;
  }

  private salvarPosicao(): void {
    try {
      writeFileSync(this.opcoes.arquivoPosicao, JSON.stringify(this.anel));
    } catch (erro) {
      console.error('[jarvis] Não consegui guardar a posição do widget:', erro);
    }
  }
}

function lerBalao(valor: unknown): Balao {
  if (typeof valor !== 'object' || valor === null) return null;
  const { largura, altura } = valor as { largura?: unknown; altura?: unknown };
  if (typeof largura !== 'number' || typeof altura !== 'number') return null;
  if (!Number.isFinite(largura) || !Number.isFinite(altura) || largura <= 0 || altura <= 0) return null;
  return { largura: Math.min(largura, BALAO_MAXIMO.largura), altura: Math.min(altura, BALAO_MAXIMO.altura) };
}
