// Ponte entre a tela (isolada, em sandbox) e o processo principal.
import electron = require('electron');

const { contextBridge, ipcRenderer } = electron;

type LayoutWidget = { lado: 'esquerda' | 'direita'; vertical: 'topo' | 'base' };

contextBridge.exposeInMainWorld('jarvis', {
  /** Endereço do backend local e token desta abertura. */
  obterConexao: (): Promise<{ endereco: string; token: string }> =>
    ipcRenderer.invoke('jarvis:conexao'),
  /** Guarda a chave da OpenRouter (cifrada pelo processo principal). Ela não volta para a tela. */
  salvarChave: (chave: string): Promise<{ ok: boolean; mensagem?: string }> =>
    ipcRenderer.invoke('jarvis:salvarChave', chave),
  apagarChave: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('jarvis:apagarChave'),
  /** Só a janela do widget usa (o processo principal recusa as outras). */
  widget: {
    /** Tamanho do balão aberto (null = fechado). Devolve de que lado do anel ele abre. */
    balao: (tamanho: { largura: number; altura: number } | null): Promise<LayoutWidget> =>
      ipcRenderer.invoke('jarvis:widgetBalao', tamanho),
    /** Arrastar o anel: deslocamento em pixels de tela desde o início do arrasto. */
    arrastar: (fase: 'inicio' | 'mover' | 'fim', dx = 0, dy = 0): void =>
      ipcRenderer.send('jarvis:widgetArrastar', fase, dx, dy),
    menu: (): void => ipcRenderer.send('jarvis:widgetMenu'),
    abrirPainel: (): void => ipcRenderer.send('jarvis:abrirPainel'),
    /** Avisa quando o lado do balão muda (o anel foi arrastado). Devolve como parar de ouvir. */
    aoMudarLayout: (ouvinte: (layout: LayoutWidget) => void): (() => void) => {
      const repassar = (_e: unknown, layout: LayoutWidget) => ouvinte(layout);
      ipcRenderer.on('jarvis:widgetLayout', repassar);
      return () => ipcRenderer.off('jarvis:widgetLayout', repassar);
    },
  },
});
