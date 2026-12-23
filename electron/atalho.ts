// Atalho global (seção 6, padrão Ctrl+Shift+J): acorda o Jarvis de qualquer programa.
// Se outro programa já usa a combinação, o Windows recusa o registro e o Jarvis avisa.
import { globalShortcut } from 'electron';

export type SituacaoAtalho =
  | { tipo: 'ligado'; atalho: string }
  | { tipo: 'ocupado'; atalho: string }
  | { tipo: 'invalido'; atalho: string };

let atual: string | null = null;

/** Troca o atalho registrado. Devolve se deu certo, se está ocupado por outro programa ou se é inválido. */
export function registrarAtalho(atalho: string, acao: () => void): SituacaoAtalho {
  desligarAtalho();
  let ok: boolean;
  try {
    ok = globalShortcut.register(atalho, acao);
  } catch {
    return { tipo: 'invalido', atalho };
  }
  if (!ok) return { tipo: 'ocupado', atalho };
  atual = atalho;
  return { tipo: 'ligado', atalho };
}

export function desligarAtalho(): void {
  if (atual) globalShortcut.unregister(atual);
  atual = null;
}

/** Aviso para a notificação e para a bandeja, com problema e solução. */
export function textoAvisoAtalho(situacao: SituacaoAtalho): string | null {
  if (situacao.tipo === 'ocupado') {
    return `O atalho ${situacao.atalho} já é usado por outro programa. Feche esse programa e abra o Jarvis de novo, ou troque o atalho em Ajustes. Enquanto isso, clique no anel para falar.`;
  }
  if (situacao.tipo === 'invalido') {
    return `O atalho "${situacao.atalho}" não é uma combinação de teclas válida. Troque em Ajustes (ex.: Ctrl+Shift+J). Enquanto isso, clique no anel para falar.`;
  }
  return null;
}
