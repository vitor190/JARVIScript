// Iniciar com o Windows (ajuste "iniciarComWindows"): grava ou apaga a entrada do Jarvis na
// inicialização do usuário (HKCU\...\Run). Aberto assim, ele vem com `--oculto`: só o widget, sem o painel.
import { app } from 'electron';

/** Argumento de quem abriu o app pela inicialização do Windows. */
export const ARG_OCULTO = '--oculto';
const NOME = 'Jarvis Script';

/**
 * Liga ou desliga. Rodando em desenvolvimento (`npm run dev`) não mexe em nada, porque a entrada
 * apontaria para o electron.exe do projeto; para testar no dev, use JARVIS_INICIO_WINDOWS=1.
 * Devolve se aplicou.
 */
export function aplicarInicioComWindows(ligar: boolean): boolean {
  if (process.platform !== 'win32') return false;
  if (!app.isPackaged && process.env.JARVIS_INICIO_WINDOWS !== '1') return false;
  const args = app.isPackaged ? [ARG_OCULTO] : [app.getAppPath(), ARG_OCULTO];
  try {
    app.setLoginItemSettings({ openAtLogin: ligar, path: executavel(), args, name: NOME });
    return true;
  } catch (erro) {
    console.error('[jarvis] Não consegui mudar o "iniciar com o Windows":', erro);
    return false;
  }
}

/**
 * O .exe que o Windows deve abrir. Na versão portátil, `process.execPath` é uma cópia descompactada numa
 * pasta temporária; o arquivo de verdade vem em PORTABLE_EXECUTABLE_FILE (posto pelo electron-builder).
 */
function executavel(): string {
  return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
}

/** O app foi aberto pela inicialização do Windows. */
export function abertoPeloWindows(): boolean {
  return process.argv.includes(ARG_OCULTO);
}
