// Regras de tarefa (seção 5.1), em funções puras: recebem "agora" como texto local.
import {
  dataValida,
  diaDoMes,
  horaValida,
  juntar,
  proximoDiaUtil,
  somarDias,
  somarMeses,
  somarMinutos,
} from '../../../shared/datas.js';
import { PRIORIDADES, REPETICOES } from '../../../shared/tipos.js';
import type { AlteracaoTarefa, NovaTarefa, Repeticao } from '../../../shared/tipos.js';

export const TITULO_MAXIMO = 200;
export const DESCRICAO_MAXIMA = 2000;
/** Antecedência máxima do lembrete: 30 dias. */
export const LEMBRETE_MAXIMO_MIN = 30 * 24 * 60;
/** Adiamento máximo: 7 dias. */
export const ADIAMENTO_MAXIMO_MIN = 7 * 24 * 60;
/** Hora do lembrete de tarefa sem hora. */
export const HORA_LEMBRETE_SEM_HORA = '09:00';

/** Erro de regra, com mensagem pronta para mostrar ou falar. */
export class ErroRegra extends Error {}

const CAMPOS = ['titulo', 'descricao', 'data', 'hora', 'prioridade', 'repeticao', 'lembreteMin'] as const;
type Campo = (typeof CAMPOS)[number];

// ───────────────────────── validação ─────────────────────────

function validarTitulo(valor: unknown): string {
  if (typeof valor !== 'string') throw new ErroRegra('O título é obrigatório e precisa ser um texto.');
  const titulo = valor.trim();
  if (titulo.length === 0) throw new ErroRegra('O título não pode ficar vazio.');
  if (titulo.length > TITULO_MAXIMO) {
    throw new ErroRegra(`O título pode ter no máximo ${TITULO_MAXIMO} caracteres (veio com ${titulo.length}).`);
  }
  return titulo;
}

function validarData(valor: unknown): string | null {
  if (valor === null) return null;
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new ErroRegra(`Data inválida: ${JSON.stringify(valor)}. Use o formato AAAA-MM-DD, por exemplo 2026-12-25.`);
  }
  if (!dataValida(valor)) {
    const [ano, mes, dia] = String(valor).split('-');
    throw new ErroRegra(`A data ${dia}/${mes}/${ano} não existe no calendário.`);
  }
  return valor;
}

function validarHora(valor: unknown): string | null {
  if (valor === null) return null;
  if (!horaValida(valor)) {
    throw new ErroRegra(`Hora inválida: ${JSON.stringify(valor)}. Use HH:MM, de 00:00 a 23:59.`);
  }
  return valor;
}

function validarLembrete(valor: unknown): number | null {
  if (valor === null) return null;
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < 0 || valor > LEMBRETE_MAXIMO_MIN) {
    throw new ErroRegra(
      `Antecedência do lembrete inválida: ${JSON.stringify(valor)}. Use minutos inteiros de 0 a ${LEMBRETE_MAXIMO_MIN}, ou null para sem lembrete.`,
    );
  }
  return valor;
}

/** Valida o corpo de uma criação ou alteração. Campos ausentes ficam ausentes. */
export function validarCampos(corpo: unknown, criacao: boolean): AlteracaoTarefa {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) {
    throw new ErroRegra('Envie um objeto JSON com os campos da tarefa.');
  }
  const entrada = corpo as Record<string, unknown>;
  for (const chave of Object.keys(entrada)) {
    if (!CAMPOS.includes(chave as Campo)) {
      throw new ErroRegra(`Campo desconhecido: "${chave}". Campos aceitos: ${CAMPOS.join(', ')}.`);
    }
  }
  if (criacao && !('titulo' in entrada)) throw new ErroRegra('O título é obrigatório.');

  const saida: AlteracaoTarefa = {};
  if ('titulo' in entrada) saida.titulo = validarTitulo(entrada.titulo);
  if ('descricao' in entrada) {
    const d = entrada.descricao;
    if (d !== null && typeof d !== 'string') throw new ErroRegra('A descrição precisa ser um texto.');
    const texto = (d ?? '').trim();
    if (texto.length > DESCRICAO_MAXIMA) {
      throw new ErroRegra(`A descrição pode ter no máximo ${DESCRICAO_MAXIMA} caracteres.`);
    }
    saida.descricao = texto;
  }
  if ('data' in entrada) saida.data = validarData(entrada.data);
  if ('hora' in entrada) saida.hora = validarHora(entrada.hora);
  if ('prioridade' in entrada) {
    if (!PRIORIDADES.includes(entrada.prioridade as never)) {
      throw new ErroRegra(`Prioridade inválida: ${JSON.stringify(entrada.prioridade)}. Use ${PRIORIDADES.join(', ')}.`);
    }
    saida.prioridade = entrada.prioridade as NovaTarefa['prioridade'];
  }
  if ('repeticao' in entrada) {
    if (!REPETICOES.includes(entrada.repeticao as never)) {
      throw new ErroRegra(`Repetição inválida: ${JSON.stringify(entrada.repeticao)}. Use ${REPETICOES.join(', ')}.`);
    }
    saida.repeticao = entrada.repeticao as Repeticao;
  }
  if ('lembreteMin' in entrada) saida.lembreteMin = validarLembrete(entrada.lembreteMin);
  return saida;
}

/** Valida os minutos de um adiamento (soneca). */
export function validarAdiamento(minutos: unknown): number {
  if (typeof minutos !== 'number' || !Number.isInteger(minutos) || minutos < 1 || minutos > ADIAMENTO_MAXIMO_MIN) {
    throw new ErroRegra(`Adiamento inválido: use minutos inteiros de 1 a ${ADIAMENTO_MAXIMO_MIN}.`);
  }
  return minutos;
}

// ───────────────────────── regras ─────────────────────────

/** Hora sem data: hoje, se a hora ainda não passou; senão, amanhã. `agora` = AAAA-MM-DDTHH:MM. */
export function dataParaHoraSemData(hora: string, agora: string): string {
  const [hoje, horaAgora] = agora.split('T') as [string, string];
  return hora >= horaAgora ? hoje : somarDias(hoje, 1);
}

/** Antecedência padrão de uma tarefa nova que não falou de lembrete: com hora, 0; sem hora, null. */
export function lembretePadrao(hora: string | null): number | null {
  return hora ? 0 : null;
}

/**
 * Quando o lembrete toca (AAAA-MM-DDTHH:MM) ou null.
 * - Sem data ou sem antecedência: sem lembrete.
 * - Sem hora: 09:00 do dia.
 * - Antecedência já passada mas compromisso não: na hora do compromisso.
 */
export function calcularLembrarEm(
  t: { data: string | null; hora: string | null; lembreteMin: number | null },
  agora: string,
): string | null {
  if (t.data === null || t.lembreteMin === null) return null;
  if (t.hora === null) return juntar(t.data, HORA_LEMBRETE_SEM_HORA);
  const compromisso = juntar(t.data, t.hora);
  const antecipado = somarMinutos(compromisso, -t.lembreteMin);
  if (antecipado < agora && compromisso >= agora) return compromisso;
  return antecipado;
}

/** Um passo da repetição a partir de uma data. */
export function passoRepeticao(data: string, repeticao: Repeticao, diaMensal: number | null): string {
  switch (repeticao) {
    case 'diaria':
      return somarDias(data, 1);
    case 'dias_uteis':
      return proximoDiaUtil(data);
    case 'semanal':
      return somarDias(data, 7);
    case 'mensal':
      return somarMeses(data, 1, diaMensal ?? diaDoMes(data));
    case 'nenhuma':
      throw new Error('Tarefa sem repetição não tem próxima ocorrência.');
  }
}

/**
 * Data da próxima ocorrência de uma tarefa repetida, pulando as que ficaram no passado.
 * Uma ocorrência é passada se o seu momento (data + hora, ou o fim do dia sem hora) já passou.
 */
export function proximaOcorrencia(
  t: { data: string | null; hora: string | null; repeticao: Repeticao; diaMensal: number | null },
  agora: string,
): string | null {
  if (t.repeticao === 'nenhuma') return null;
  const hoje = agora.split('T')[0]!;
  let data = passoRepeticao(t.data ?? hoje, t.repeticao, t.diaMensal);
  const passou = (d: string) => (t.hora ? juntar(d, t.hora) < agora : d < hoje);
  while (passou(data)) data = passoRepeticao(data, t.repeticao, t.diaMensal);
  return data;
}
