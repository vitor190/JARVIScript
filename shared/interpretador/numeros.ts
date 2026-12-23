// Números escritos por extenso ("dezenove", "vinte e cinco", "uma") ou em algarismos.
import type { Palavra } from './texto.js';

const VALORES: Record<string, number> = {
  zero: 0,
  um: 1,
  uma: 1,
  primeiro: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  catorze: 14,
  quatorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezasseis: 16,
  dezessete: 17,
  dezassete: 17,
  dezoito: 18,
  dezenove: 19,
  dezanove: 19,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
  cem: 100,
};

const DEZENAS = new Set([20, 30, 40, 50, 60, 70, 80, 90]);

export interface NumeroLido {
  valor: number;
  /** Índice da primeira palavra depois do número. */
  prox: number;
}

/** Valor de uma palavra só ("dezenove" → 19, "15" → 15), ou null. */
export function valorDaPalavra(p: Palavra | undefined): number | null {
  if (!p) return null;
  if (/^\d+$/.test(p.n)) return Number(p.n);
  return VALORES[p.n] ?? null;
}

/**
 * Lê um número a partir da palavra `k`: "15", "dezenove", "vinte e cinco".
 * "dezenove e trinta" lê só o 19 (trinta não completa dezenove).
 */
export function lerNumero(palavras: Palavra[], k: number): NumeroLido | null {
  const p = palavras[k];
  if (!p) return null;
  const valor = valorDaPalavra(p);
  if (valor === null) return null;
  if (DEZENAS.has(valor) && !/^\d/.test(p.n) && palavras[k + 1]?.n === 'e') {
    const unidade = palavras[k + 2] && !/^\d/.test(palavras[k + 2]!.n) ? valorDaPalavra(palavras[k + 2]) : null;
    if (unidade !== null && unidade >= 1 && unidade <= 9) return { valor: valor + unidade, prox: k + 3 };
  }
  return { valor, prox: k + 1 };
}

const POR_EXTENSO_FEMININO = ['zero', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];

/** Quantidade para a fala, no feminino ("uma", "duas"); acima de dez, em algarismos. */
export function quantidade(n: number): string {
  return POR_EXTENSO_FEMININO[n] ?? String(n);
}
