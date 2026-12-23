// Funções puras da Agenda (tela): textos de data em português e regras de exibição.
import { diaDaSemana, somarDias } from './datas.js';
import type { Repeticao, Tarefa } from './tipos.js';

export const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export const NOMES_REPETICAO: Record<Repeticao, string> = {
  nenhuma: 'Não repete',
  diaria: 'Todo dia',
  dias_uteis: 'Dias úteis (seg a sex)',
  semanal: 'Toda semana',
  mensal: 'Todo mês',
};

function partes(data: string): [number, number, number] {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number];
  return [a, m, d];
}

/** "dezembro de 2026" */
export function nomeDoMes(data: string): string {
  const [ano, mes] = partes(data);
  return `${MESES[mes - 1]} de ${ano}`;
}

/** "quarta-feira, 23" */
export function tituloDoDia(data: string): string {
  return `${DIAS_SEMANA[diaDaSemana(data)]}, ${partes(data)[2]}`;
}

/** "quarta-feira, 23 de dezembro de 2026" (para leitor de tela). */
export function dataPorExtenso(data: string): string {
  const [ano, mes, dia] = partes(data);
  return `${DIAS_SEMANA[diaDaSemana(data)]}, ${dia} de ${MESES[mes - 1]} de ${ano}`;
}

/** "qua 23/12" ou "qua 23/12/2027" se for de outro ano. */
export function dataCurta(data: string, hoje: string): string {
  const [ano, mes, dia] = partes(data);
  const base = `${DIAS_CURTOS[diaDaSemana(data)]} ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
  return ano === partes(hoje)[0] ? base : `${base}/${ano}`;
}

/** Primeiro dia do mês da data. */
export function inicioDoMes(data: string): string {
  return `${data.slice(0, 8)}01`;
}

/** As 42 datas (6 semanas, começando na segunda) que mostram o mês da data. */
export function diasDaGrade(data: string): string[] {
  const primeiro = inicioDoMes(data);
  const recuo = (diaDaSemana(primeiro) + 6) % 7; // segunda = 0
  const inicio = somarDias(primeiro, -recuo);
  return Array.from({ length: 42 }, (_, i) => somarDias(inicio, i));
}

/** Segunda-feira da semana da data. */
export function inicioDaSemana(data: string): string {
  return somarDias(data, -((diaDaSemana(data) + 6) % 7));
}

/**
 * Atrasada: pendente e o momento já passou (data+hora antes de agora; sem hora, o dia todo antes de hoje).
 * `agora` no formato AAAA-MM-DDTHH:MM.
 */
export function estaAtrasada(t: Tarefa, agora: string): boolean {
  if (t.status !== 'pendente' || !t.data) return false;
  if (t.hora) return `${t.data}T${t.hora}` < agora;
  return t.data < agora.slice(0, 10);
}

/** Ordem do dia: com hora primeiro, pela hora; depois sem hora; empate pelo id. */
export function compararNoDia(a: Tarefa, b: Tarefa): number {
  if (a.hora && b.hora && a.hora !== b.hora) return a.hora < b.hora ? -1 : 1;
  if (a.hora && !b.hora) return -1;
  if (!a.hora && b.hora) return 1;
  return a.id - b.id;
}

/** Ordem cronológica: data, hora (sem hora no fim do dia), id. */
export function compararCronologico(a: Tarefa, b: Tarefa): number {
  const da = a.data ?? '9999-99-99';
  const db = b.data ?? '9999-99-99';
  if (da !== db) return da < db ? -1 : 1;
  return compararNoDia(a, b);
}
