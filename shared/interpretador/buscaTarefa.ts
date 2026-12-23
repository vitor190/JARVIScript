// Acha uma tarefa pelo nome dito, tolerando pequenos erros de transcrição ("dentixta" → "dentista").
import type { StatusTarefa, Tarefa } from '../tipos.js';
import { normalizar } from './texto.js';

/** Palavras que não ajudam a achar a tarefa. */
const VAZIAS = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'nos', 'nas',
  'pro', 'pra', 'para', 'com', 'por', 'que', 'meu', 'minha', 'tarefa', 'tarefas', 'lembrete', 'compromisso', 'aquela', 'aquele',
]);

/** Similaridade mínima entre duas palavras para contarem como a mesma. */
const LIMIAR_PALAVRA = 0.7;
/** Parte mínima da consulta que precisa bater. */
const LIMIAR_TAREFA = 0.6;

/** Distância de edição (Levenshtein) entre dois textos. */
export function distancia(a: string, b: string): number {
  if (a === b) return 0;
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(anterior[j]! + 1, atual[j - 1]! + 1, anterior[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    anterior = atual;
  }
  return anterior[b.length]!;
}

/** Palavras significativas, normalizadas. */
export function palavrasChave(texto: string): string[] {
  return (normalizar(texto).match(/[a-z0-9]+/g) ?? []).filter((p) => !VAZIAS.has(p));
}

/** 1 = iguais; 0 = nada a ver. Palavras curtas (até 3 letras) só valem iguais. */
function semelhanca(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length <= 3 || b.length <= 3) return 0;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.9;
  return 1 - distancia(a, b) / Math.max(a.length, b.length);
}

/** Quanto do que foi dito aparece no título (0 a 1). */
export function pontuar(consulta: string[], titulo: string): number {
  if (consulta.length === 0) return 0;
  const doTitulo = palavrasChave(titulo);
  if (doTitulo.length === 0) return 0;
  let soma = 0;
  for (const q of consulta) {
    const melhor = Math.max(...doTitulo.map((t) => semelhanca(q, t)));
    if (melhor >= LIMIAR_PALAVRA) soma += melhor;
  }
  return soma / consulta.length;
}

export type ResultadoBusca =
  | { tipo: 'uma'; tarefa: Tarefa }
  | { tipo: 'varias'; tarefas: Tarefa[] }
  | { tipo: 'nenhuma' };

function compararData(a: Tarefa, b: Tarefa): number {
  const da = a.data ?? '9999-99-99';
  const db = b.data ?? '9999-99-99';
  if (da !== db) return da < db ? -1 : 1;
  return (a.hora ?? '99:99').localeCompare(b.hora ?? '99:99') || a.id - b.id;
}

/**
 * Procura a tarefa pelo nome. Prefere as do `status` pedido (pendentes, para concluir; concluídas, para reabrir).
 * Títulos diferentes com a mesma nota viram `varias` (o Jarvis pergunta qual).
 * O mesmo título repetido (ocorrências) fica com a mais próxima no calendário.
 */
export function buscarTarefa(consulta: string, tarefas: Tarefa[], status: StatusTarefa = 'pendente'): ResultadoBusca {
  const palavras = palavrasChave(consulta);
  if (palavras.length === 0) return { tipo: 'nenhuma' };
  let candidatas = tarefas
    .map((tarefa) => ({ tarefa, nota: pontuar(palavras, tarefa.titulo) }))
    .filter((c) => c.nota >= LIMIAR_TAREFA);
  if (candidatas.length === 0) return { tipo: 'nenhuma' };
  if (candidatas.some((c) => c.tarefa.status === status)) {
    candidatas = candidatas.filter((c) => c.tarefa.status === status);
  }
  const melhor = Math.max(...candidatas.map((c) => c.nota));
  const empatadas = candidatas.filter((c) => c.nota >= melhor - 0.05).map((c) => c.tarefa).sort(compararData);
  const titulos = new Set(empatadas.map((t) => normalizar(t.titulo).trim()));
  if (titulos.size === 1) return { tipo: 'uma', tarefa: empatadas[0]! };
  return { tipo: 'varias', tarefas: empatadas };
}
