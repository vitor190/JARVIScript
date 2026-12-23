// Ponte entre a tela (isolada, em sandbox) e o processo principal.
import electron = require('electron');

const { contextBridge, ipcRenderer } = electron;

contextBridge.exposeInMainWorld('jarvis', {
  /** Endereço do backend local e token desta abertura. */
  obterConexao: (): Promise<{ endereco: string; token: string }> =>
    ipcRenderer.invoke('jarvis:conexao'),
  /** Encerra o app (o painel fechado só se esconde). */
  sair: (): Promise<void> => ipcRenderer.invoke('jarvis:sair'),
});
