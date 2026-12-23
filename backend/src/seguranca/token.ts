import { timingSafeEqual } from 'node:crypto';

/** Chave de injeção do token desta abertura do app. */
export const TOKEN_JARVIS = Symbol('TOKEN_JARVIS');

/** Nome do cabeçalho que toda chamada a /api precisa trazer. */
export const CABECALHO_TOKEN = 'x-jarvis-token';

/** Compara o token recebido com o esperado em tempo constante. */
export function tokenConfere(recebido: unknown, esperado: string): boolean {
  if (typeof recebido !== 'string' || esperado.length === 0) return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}
