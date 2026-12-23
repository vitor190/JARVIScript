// Texto normalizado e dividido em palavras, guardando a posição de cada uma no texto original.
// A normalização troca caractere por caractere (minúsculas, sem acento), então as posições batem.

export interface Palavra {
  /** Forma normalizada: minúsculas, sem acentos. */
  n: string;
  /** Início no texto original. */
  i: number;
  /** Fim (exclusivo) no texto original. */
  f: number;
}

/** Minúsculas e sem acentos, com o mesmo comprimento do texto original. */
export function normalizar(texto: string): string {
  let saida = '';
  for (const c of texto) {
    const n = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    saida += n.length === c.length ? n : c.length === 1 ? ' ' : c;
  }
  return saida;
}

// Ordem importa: formatos de hora e data antes dos números soltos.
const RE_PALAVRA =
  /\d{1,2}:\d{2}|\d{1,2}h(?:\d{2})?(?:min)?(?![a-z])|\d{1,2}hs(?![a-z])|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d+|[a-z]+(?:-[a-z]+)*|\S/g;

/** Divide o texto em palavras (e sinais soltos), com a forma normalizada e a posição. */
export function dividir(texto: string): Palavra[] {
  const normal = normalizar(texto);
  const palavras: Palavra[] = [];
  for (const m of normal.matchAll(RE_PALAVRA)) {
    palavras.push({ n: m[0], i: m.index, f: m.index + m[0].length });
  }
  return palavras;
}

/** true para sinais de pontuação soltos. */
export function ehSinal(p: Palavra | undefined): boolean {
  return !!p && /^[^\da-z]$/.test(p.n);
}

/**
 * Junta de volta, no texto original, as palavras não usadas.
 * Trechos seguidos saem como no original; trechos separados, com um espaço.
 */
export function juntarRestantes(texto: string, palavras: Palavra[], usadas: boolean[]): string {
  const partes: string[] = [];
  let inicio = -1;
  let fim = -1;
  for (let k = 0; k < palavras.length; k++) {
    if (usadas[k]) {
      if (inicio >= 0) partes.push(texto.slice(inicio, fim));
      inicio = -1;
      continue;
    }
    if (inicio < 0) inicio = palavras[k]!.i;
    fim = palavras[k]!.f;
  }
  if (inicio >= 0) partes.push(texto.slice(inicio, fim));
  return partes.join(' ').replace(/\s+/g, ' ').trim();
}

/** Primeira letra maiúscula. */
export function capitalizar(texto: string): string {
  return texto ? texto[0]!.toUpperCase() + texto.slice(1) : texto;
}
