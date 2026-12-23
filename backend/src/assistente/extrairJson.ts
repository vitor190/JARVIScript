// Acha o objeto JSON numa resposta "suja" da IA: JSON puro, dentro de bloco de código,
// com texto em volta ou depois de <think>…</think> (modelos que pensam em voz alta).

/** Devolve o primeiro objeto JSON encontrado no texto, ou undefined. */
export function extrairJson(texto: string): Record<string, unknown> | undefined {
  let resto = texto;
  // Raciocínio antes da resposta: fica só o que vem depois do último </think>.
  const fimPensamento = resto.lastIndexOf('</think>');
  if (fimPensamento >= 0) resto = resto.slice(fimPensamento + '</think>'.length);
  resto = resto.trim();

  const direto = tentar(resto);
  if (direto) return direto;

  // Blocos de código ```json … ``` (ou sem linguagem).
  for (const bloco of resto.matchAll(/```[a-zA-Z]*\s*([\s\S]*?)```/g)) {
    const achado = tentar(bloco[1]!.trim()) ?? primeiroObjeto(bloco[1]!);
    if (achado) return achado;
  }

  return primeiroObjeto(resto);
}

function tentar(texto: string): Record<string, unknown> | undefined {
  if (!texto.startsWith('{')) return undefined;
  try {
    const valor: unknown = JSON.parse(texto);
    return ehObjeto(valor) ? valor : undefined;
  } catch {
    return undefined;
  }
}

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** Procura, a partir de cada "{", um trecho com chaves balanceadas (fora de strings) que seja JSON. */
function primeiroObjeto(texto: string): Record<string, unknown> | undefined {
  for (let inicio = texto.indexOf('{'); inicio >= 0; inicio = texto.indexOf('{', inicio + 1)) {
    const fim = fechamento(texto, inicio);
    if (fim < 0) continue;
    const achado = tentar(texto.slice(inicio, fim + 1));
    if (achado) return achado;
  }
  return undefined;
}

/** Posição da "}" que fecha a "{" em `inicio`, ou -1. */
function fechamento(texto: string, inicio: number): number {
  let nivel = 0;
  let emString = false;
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i];
    if (emString) {
      if (c === '\\') i++;
      else if (c === '"') emString = false;
    } else if (c === '"') {
      emString = true;
    } else if (c === '{') {
      nivel++;
    } else if (c === '}') {
      nivel--;
      if (nivel === 0) return i;
    }
  }
  return -1;
}
