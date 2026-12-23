// Ícone na bandeja do Windows (seção 6) e o menu dele, o mesmo do botão direito no widget:
// abrir painel, falar, silenciar (desliga o microfone de fato) e sair.
import { Menu, nativeImage, Tray } from 'electron';
import type { BrowserWindow } from 'electron';

export interface AcoesMenu {
  abrirPainel(): void;
  falar(): void;
  silenciar(valor: boolean): void;
  sair(): void;
}

export interface SituacaoMenu {
  /** Estado da conversa (`dormindo`, `mudo`…) e o detalhe dele. */
  estado: string;
  detalhe: string;
  /** Aviso do atalho (ocupado ou inválido); null se está tudo certo. */
  avisoAtalho: string | null;
  atalho: string;
}

export class Bandeja {
  private readonly tray: Tray;
  private situacao: SituacaoMenu = { estado: 'carregando', detalhe: 'carregando', avisoAtalho: null, atalho: '' };

  constructor(
    caminhoIcone: string,
    private readonly acoes: AcoesMenu,
  ) {
    const icone = nativeImage.createFromPath(caminhoIcone);
    this.tray = new Tray(icone);
    // Clique no ícone abre o painel; o botão direito mostra o menu.
    this.tray.on('click', () => this.acoes.abrirPainel());
    this.atualizar({});
  }

  atualizar(mudancas: Partial<SituacaoMenu>): void {
    this.situacao = { ...this.situacao, ...mudancas };
    const { detalhe, avisoAtalho } = this.situacao;
    this.tray.setToolTip(`Jarvis Script · ${avisoAtalho ? 'atalho indisponível' : detalhe}`.slice(0, 127));
    this.tray.setContextMenu(this.menu());
  }

  /** Menu da bandeja e do widget, com o estado atual. */
  menu(): Menu {
    const { estado, avisoAtalho, atalho } = this.situacao;
    const mudo = estado === 'mudo';
    return Menu.buildFromTemplate([
      { label: 'Abrir painel', click: () => this.acoes.abrirPainel() },
      {
        label: atalho && !avisoAtalho ? `Falar (${atalho})` : 'Falar',
        enabled: !mudo && estado !== 'carregando',
        click: () => this.acoes.falar(),
      },
      {
        label: 'Silenciar o microfone',
        type: 'checkbox',
        checked: mudo,
        click: (item) => this.acoes.silenciar(item.checked),
      },
      ...(avisoAtalho ? [{ type: 'separator' as const }, { label: `Atalho ${atalho} ocupado ou inválido`, enabled: false }] : []),
      { type: 'separator' },
      { label: 'Sair do Jarvis', click: () => this.acoes.sair() },
    ]);
  }

  mostrarMenuEm(janela: BrowserWindow): void {
    this.menu().popup({ window: janela });
  }

  destruir(): void {
    if (!this.tray.isDestroyed()) this.tray.destroy();
  }
}
