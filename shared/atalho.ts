// Atalho global (ajuste "atalho"): texto no formato de acelerador do Electron ("Ctrl+Shift+J").
// Usado pelo backend (validar o PATCH) e pela tela (gravar a combinação apertada no teclado).

const MODIFICADORES: Record<string, string> = {
  ctrl: 'Ctrl',
  control: 'Ctrl',
  commandorcontrol: 'CommandOrControl',
  cmdorctrl: 'CmdOrCtrl',
  alt: 'Alt',
  altgr: 'AltGr',
  option: 'Alt',
  shift: 'Shift',
  super: 'Super',
  meta: 'Super',
};

const TECLAS_NOMEADAS = [
  'Space',
  'Tab',
  'Backspace',
  'Delete',
  'Insert',
  'Return',
  'Enter',
  'Up',
  'Down',
  'Left',
  'Right',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Escape',
  'Esc',
  'Plus',
  'PrintScreen',
  'num0',
  'num1',
  'num2',
  'num3',
  'num4',
  'num5',
  'num6',
  'num7',
  'num8',
  'num9',
  'numadd',
  'numsub',
  'nummult',
  'numdiv',
  'numdec',
];
const PONTUACAO = [')', '!', '@', '#', '$', '%', '^', '&', '*', '(', ':', ';', '<', '=', '>', '?', '`', '~', '[', ']', '{', '}', '|', '\\', "'", '"', ',', '-', '.', '/', '_'];

function teclaValida(tecla: string): boolean {
  if (/^[A-Za-z0-9]$/.test(tecla)) return true;
  if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(tecla)) return true;
  if (PONTUACAO.includes(tecla)) return true;
  return TECLAS_NOMEADAS.some((t) => t.toLowerCase() === tecla.toLowerCase());
}

/**
 * Confere um atalho. Precisa de pelo menos um modificador (Ctrl, Alt, Super ou Shift com outro) e de uma
 * tecla só; as teclas F1 a F24 podem vir sozinhas. Devolve null se valer, ou o problema e a solução.
 */
export function erroAtalho(texto: unknown): string | null {
  const exemplo = 'Use uma combinação como Ctrl+Shift+J ou Ctrl+Alt+Espaço.';
  if (typeof texto !== 'string' || texto.trim() === '' || texto.length > 60) return `"atalho" precisa ser uma combinação de teclas. ${exemplo}`;
  const partes = texto.trim().split('+');
  // "Ctrl+Shift++" (a tecla é o próprio "+") não é aceito: use "Plus".
  if (partes.some((p) => p.trim() === '')) return `O atalho "${texto}" está incompleto. ${exemplo}`;
  const tecla = partes.pop()!.trim();
  const modificadores = partes.map((p) => MODIFICADORES[p.trim().toLowerCase()]);
  if (modificadores.some((m) => m === undefined) || new Set(modificadores).size !== modificadores.length) {
    return `O atalho "${texto}" tem mais de uma tecla comum ou um modificador repetido. ${exemplo}`;
  }
  if (!teclaValida(tecla)) return `A tecla "${tecla}" não pode ser usada em atalho. ${exemplo}`;
  const funcao = /^F\d+$/i.test(tecla);
  const fortes = modificadores.filter((m) => m !== 'Shift').length;
  if (!funcao && fortes === 0) {
    return `O atalho "${texto}" precisa de Ctrl, Alt ou a tecla Windows, senão atrapalha a digitação. ${exemplo}`;
  }
  return null;
}

/** O pedaço de um KeyboardEvent usado para gravar o atalho. */
export interface TeclaApertada {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

/** Nome da tecla no formato do Electron a partir do `code` (independe do layout do teclado). */
function nomeDaTecla(code: string): string | null {
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1]!;
  m = /^Digit([0-9])$/.exec(code);
  if (m) return m[1]!;
  m = /^(F\d{1,2})$/.exec(code);
  if (m) return m[1]!;
  m = /^Numpad([0-9])$/.exec(code);
  if (m) return `num${m[1]!}`;
  const fixos: Record<string, string> = {
    Space: 'Space',
    Enter: 'Enter',
    Tab: 'Tab',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    NumpadAdd: 'numadd',
    NumpadSubtract: 'numsub',
    NumpadMultiply: 'nummult',
    NumpadDivide: 'numdiv',
    NumpadDecimal: 'numdec',
    Minus: '-',
    Equal: '=',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Backquote: '`',
  };
  return fixos[code] ?? null;
}

/**
 * Converte a combinação apertada em atalho ("Ctrl+Shift+J"). Devolve null enquanto só há modificadores
 * apertados ou se a tecla não serve.
 */
export function atalhoDoTeclado(e: TeclaApertada): string | null {
  const tecla = nomeDaTecla(e.code);
  if (!tecla) return null;
  const partes: string[] = [];
  if (e.ctrlKey) partes.push('Ctrl');
  if (e.altKey) partes.push('Alt');
  if (e.shiftKey) partes.push('Shift');
  if (e.metaKey) partes.push('Super');
  partes.push(tecla);
  return partes.join('+');
}

/** Atalho para mostrar: "Ctrl + Shift + J", com "Espaço" e setas em português. */
export function atalhoLegivel(atalho: string): string {
  const nomes: Record<string, string> = { space: 'Espaço', up: '↑', down: '↓', left: '←', right: '→', super: 'Windows', return: 'Enter' };
  return atalho
    .split('+')
    .map((p) => nomes[p.toLowerCase()] ?? p)
    .join(' + ');
}
