// Palavra de ativação (seção 5.4). Mesmo com a hotword, o reconhecedor às vezes erra o nome ("Jarviso",
// "Já avis", "Tervis"…). Compara sem acentos e sem maiúsculas, só nas 4 primeiras palavras ou na última,
// e devolve o resto da frase (o pedido) com os acentos e maiúsculas originais.
import { normalizar } from '../../../shared/interpretador/texto.js';

export interface Ativacao {
  /** O trecho que foi tomado pelo nome, como foi transcrito ("Jarvis", "Já avis"). */
  nome: string;
  /** O resto da frase, sem o nome: "Jarvis, que horas são?" → "que horas são?". Vazio se só disse o nome. */
  pedido: string;
}

interface Palavra {
  n: string;
  i: number;
  f: number;
}

/** Saídas reais do modelo para "Jarvis": jarvis, jarviso, jarvisto, jarvisz, jervis, jávis. */
const RE_NOME = /^j[ae]r?vi[sz][a-z]{0,2}$/;
/** "Já avis", "Já avise", "Já vis": o nome partido em duas palavras. Nunca "já vi", "já avisei". */
const SEGUNDAS_DE_JA = new Set(['avis', 'avise', 'vis']);
/** Só valem quando a frase inteira é o nome: "Tervis", "Gravis", "Chaves", "Ei Braves". */
const SO_A_PALAVRA = new Set(['tervis', 'gravis', 'chaves', 'braves']);
/** Chamados antes do nome que não mudam nada: "Ei, Jarvis", "Ô Chaves". */
const CHAMADOS = new Set(['ei', 'oi', 'o', 'ola', 'alo', 'hey', 'ok', 'okay']);
const JANELA_INICIO = 4;

function palavras(texto: string): Palavra[] {
  const normal = normalizar(texto);
  return [...normal.matchAll(/[a-z0-9]+/g)].map((m) => ({ n: m[0], i: m.index, f: m.index + m[0].length }));
}

/** Quantas palavras a partir de `k` formam o nome (0 = nenhuma). */
function nomeEm(lista: Palavra[], k: number): number {
  const p = lista[k];
  if (!p) return 0;
  if (RE_NOME.test(p.n)) return 1;
  if (p.n === 'ja' && SEGUNDAS_DE_JA.has(lista[k + 1]?.n ?? '')) return 2;
  return 0;
}

/** Tira pontuação e espaços das pontas do pedido ("…, que horas são?" → "que horas são?"). */
function limparInicio(texto: string): string {
  return texto.replace(/^[\s,.;:!?…\-–—]+/u, '').trim();
}
function limparFim(texto: string): string {
  return texto.replace(/[\s,;:\-–—]+$/u, '').trim();
}

/** Procura o nome do Jarvis na frase transcrita. null = não chamou o Jarvis (a frase deve ser descartada). */
export function acharAtivacao(texto: string): Ativacao | null {
  const lista = palavras(texto);
  if (lista.length === 0) return null;

  // Só o nome (com um chamado antes, como "Ei"): aceita também os erros que só valem sozinhos.
  const semChamados = lista.filter((p, k) => !(CHAMADOS.has(p.n) && k < lista.length - 1));
  if (semChamados.length === 1 && (SO_A_PALAVRA.has(semChamados[0]!.n) || RE_NOME.test(semChamados[0]!.n))) {
    return { nome: texto.slice(semChamados[0]!.i, semChamados[0]!.f), pedido: '' };
  }
  if (semChamados.length === 2 && nomeEm(semChamados, 0) === 2) {
    return { nome: texto.slice(semChamados[0]!.i, semChamados[1]!.f), pedido: '' };
  }

  // Nas 4 primeiras palavras, ou na última (ou nas duas últimas, se partido).
  const ultima = lista.length - 1;
  const candidatos = [...Array(Math.min(JANELA_INICIO, lista.length)).keys(), ultima - 1, ultima];
  for (const k of candidatos) {
    const tamanho = nomeEm(lista, k);
    if (tamanho === 0) continue;
    const noInicio = k < JANELA_INICIO;
    if (!noInicio && k + tamanho - 1 !== ultima) continue;
    const fim = lista[k + tamanho - 1]!.f;
    // O pedido é o que vem depois do nome; se ele fecha a frase ("Que horas são, Jarvis?"), o que vem antes.
    const depois = limparInicio(texto.slice(fim));
    const pedido = /[\p{L}\p{N}]/u.test(depois) ? depois : limparFim(texto.slice(0, lista[k]!.i));
    return { nome: texto.slice(lista[k]!.i, fim), pedido };
  }
  return null;
}
