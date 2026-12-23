// Confere o formato da resposta da IA (seção 5.5) antes de executar qualquer ação.
// Formato quebrado no topo (sem "fala" ou sem "acoes") = resposta inválida (plano B).
// Ação com campo errado = falha dita ao usuário, sem executar nenhuma das ações.
// As regras de conteúdo (data existe, título cabe etc.) são as da API, aplicadas ao executar.
import { ADIAMENTO_PADRAO_MIN } from '../../../shared/interpretador/interpretar.js';
import { PRIORIDADES, REPETICOES } from '../../../shared/tipos.js';
import type { Acao, Prioridade, Repeticao, TipoAcao } from '../../../shared/tipos.js';
import { ErroRegra } from '../tarefas/regras.js';

export const TIPOS_ACAO: readonly TipoAcao[] = ['criar', 'atualizar', 'concluir', 'reabrir', 'excluir', 'adiar', 'desfazer'];
/** Mais que isso num comando só é sinal de resposta descontrolada. */
export const ACOES_MAXIMAS = 20;
export const FALA_MAXIMA = 600;

/** A IA respondeu algo que não está no formato combinado. */
export class ErroRespostaInvalida extends Error {}

/** Lê `fala` e a lista bruta de `acoes`. */
export function lerResposta(dado: Record<string, unknown>): { fala: string; acoes: unknown[] } {
  const { fala, acoes } = dado;
  if (typeof fala !== 'string' || fala.trim().length === 0) {
    throw new ErroRespostaInvalida('a resposta veio sem "fala".');
  }
  if (acoes !== undefined && acoes !== null && !Array.isArray(acoes)) {
    throw new ErroRespostaInvalida('"acoes" não é uma lista.');
  }
  const texto = fala.trim();
  return { fala: texto.length > FALA_MAXIMA ? `${texto.slice(0, FALA_MAXIMA - 1)}…` : texto, acoes: acoes ?? [] };
}

/** Valida todas as ações; na primeira errada, ErroRegra com o motivo (nada é executado). */
export function validarAcoes(brutas: unknown[]): Acao[] {
  if (brutas.length > ACOES_MAXIMAS) {
    throw new ErroRegra(`a IA pediu ${brutas.length} ações de uma vez; o máximo é ${ACOES_MAXIMAS}.`);
  }
  return brutas.map((bruta, i) => validarAcao(bruta, i + 1));
}

function validarAcao(bruta: unknown, n: number): Acao {
  if (typeof bruta !== 'object' || bruta === null || Array.isArray(bruta)) {
    throw new ErroRegra(`a ação ${n} da IA veio num formato que não entendo.`);
  }
  const a = bruta as Record<string, unknown>;
  const problema = (campo: string, esperado: string) =>
    new ErroRegra(`a ação ${n} da IA veio com "${campo}" inválido (esperava ${esperado}).`);
  const nulo = (v: unknown) => v === null || v === undefined;

  if (typeof a.tipo !== 'string' || !TIPOS_ACAO.includes(a.tipo as TipoAcao)) {
    throw new ErroRegra(`a IA pediu uma ação que não existe ("${String(a.tipo)}").`);
  }
  const tipo = a.tipo as TipoAcao;

  const texto = (campo: string): string | null => {
    const v = a[campo];
    if (nulo(v)) return null;
    if (typeof v !== 'string') throw problema(campo, 'texto ou null');
    return v;
  };
  const inteiro = (campo: string): number | null => {
    let v = a[campo];
    if (nulo(v)) return null;
    if (typeof v === 'string' && /^\d+$/.test(v.trim())) v = Number(v.trim());
    if (typeof v !== 'number' || !Number.isInteger(v)) throw problema(campo, 'número inteiro ou null');
    return v;
  };
  const escolha = <T extends string>(campo: string, opcoes: readonly T[]): T | null => {
    const v = a[campo];
    if (nulo(v)) return null;
    if (typeof v !== 'string' || !opcoes.includes(v as T)) throw problema(campo, opcoes.join(', '));
    return v as T;
  };

  const acao: Acao = {
    tipo,
    id: inteiro('id'),
    titulo: texto('titulo'),
    descricao: texto('descricao'),
    data: texto('data'),
    hora: texto('hora'),
    prioridade: escolha<Prioridade>('prioridade', PRIORIDADES),
    repeticao: escolha<Repeticao>('repeticao', REPETICOES),
    lembreteMin: inteiro('lembreteMin'),
    minutos: inteiro('minutos'),
  };
  if (tipo === 'criar' && !acao.titulo?.trim()) {
    throw new ErroRegra(`a ação ${n} da IA pediu para criar uma tarefa sem título.`);
  }
  if (tipo === 'adiar' && acao.minutos === null) acao.minutos = ADIAMENTO_PADRAO_MIN;
  return acao;
}
