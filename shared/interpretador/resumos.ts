// Falas prontas do interpretador local: resumos da agenda, hora, data e descrição de quando.
import { compararCronologico, compararNoDia, DIAS_SEMANA, estaAtrasada, inicioDaSemana, MESES } from '../agenda.js';
import { diaDaSemana, diaDoMes, somarDias } from '../datas.js';
import type { Repeticao, Tarefa } from '../tipos.js';
import { quantidade } from './numeros.js';

/** Quantas tarefas um resumo cita pelo nome; o resto vira "e mais N". */
const MAXIMO_CITADAS = 6;

/** Título como entra no meio de uma frase: "Entregar relatório" → "entregar relatório" (siglas ficam). */
export function tituloFalado(titulo: string): string {
  if (titulo.length > 1 && titulo[1] === titulo[1]!.toUpperCase() && /[A-Z]/.test(titulo[1]!)) return titulo;
  return titulo ? titulo[0]!.toLowerCase() + titulo.slice(1) : titulo;
}

/** "a", "a; e b", "a; b; e c" (como no exemplo da spec). */
export function juntarLista(itens: string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join('; ')}; e ${itens[itens.length - 1]}`;
}

function plural(n: number, singular: string, varias: string): string {
  return `${quantidade(n)} ${n === 1 ? singular : varias}`;
}

/** "hoje", "amanhã", "sexta-feira, dia 25", "dia 5 de janeiro", "dia 5 de janeiro de 2028". */
export function descreverDia(data: string, hoje: string): string {
  if (data === hoje) return 'hoje';
  if (data === somarDias(hoje, 1)) return 'amanhã';
  if (data === somarDias(hoje, -1)) return 'ontem';
  if (data > hoje && data <= somarDias(hoje, 6)) return `${DIAS_SEMANA[diaDaSemana(data)]}, dia ${diaDoMes(data)}`;
  const [ano, mes, dia] = data.split('-').map(Number) as [number, number, number];
  const base = `dia ${dia} de ${MESES[mes - 1]}`;
  // O ano só aparece se for outro e a data não estiver nos próximos meses ("dia 5 de janeiro" em dezembro dispensa).
  const mesmoAno = ano === Number(hoje.slice(0, 4));
  const logoAdiante = data > hoje && data < somarDias(hoje, 300);
  return mesmoAno || logoAdiante ? base : `${base} de ${ano}`;
}

/** "todo dia", "nos dias úteis", "toda sexta-feira", "todo dia 5". */
export function descreverRepeticao(repeticao: Repeticao, data: string | null): string {
  switch (repeticao) {
    case 'diaria':
      return 'todo dia';
    case 'dias_uteis':
      return 'nos dias úteis';
    case 'semanal': {
      if (!data) return 'toda semana';
      const d = diaDaSemana(data);
      return `${d === 0 || d === 6 ? 'todo' : 'toda'} ${DIAS_SEMANA[d]}`;
    }
    case 'mensal':
      return data ? `todo dia ${diaDoMes(data)}` : 'todo mês';
    case 'nenhuma':
      return '';
  }
}

/** Quando a tarefa acontece, para a fala: "amanhã às 15:00", "todo dia às 09:00", "sem data". */
export function descreverQuando(t: Pick<Tarefa, 'data' | 'hora' | 'repeticao'>, hoje: string): string {
  const hora = t.hora ? `às ${t.hora}` : '';
  if (t.repeticao !== 'nenhuma') {
    return [descreverRepeticao(t.repeticao, t.data), hora].filter(Boolean).join(' ');
  }
  if (!t.data) return 'sem data';
  return [descreverDia(t.data, hoje), hora].filter(Boolean).join(' ');
}

function itemDoDia(t: Tarefa): string {
  return t.hora ? `às ${t.hora}, ${tituloFalado(t.titulo)}` : tituloFalado(t.titulo);
}

function citar(itens: string[]): string {
  const citados = itens.slice(0, MAXIMO_CITADAS);
  const resto = itens.length - citados.length;
  if (resto > 0) citados.push(`mais ${plural(resto, 'tarefa', 'tarefas')}`);
  return juntarLista(citados);
}

function pendentes(tarefas: Tarefa[]): Tarefa[] {
  return tarefas.filter((t) => t.status === 'pendente');
}

function atrasadas(tarefas: Tarefa[], agora: string): Tarefa[] {
  return tarefas.filter((t) => estaAtrasada(t, agora)).sort(compararCronologico);
}

/** "Há também duas atrasadas: a; e b." */
function fraseAtrasadas(lista: Tarefa[], abertura: string): string {
  if (lista.length === 0) return '';
  const nomes = citar(lista.map((t) => tituloFalado(t.titulo)));
  return `${abertura} ${plural(lista.length, 'atrasada', 'atrasadas')}: ${nomes}.`;
}

/**
 * Resumo de um dia. Hoje: as pendentes que ainda vêm e, à parte, as atrasadas.
 * Ex.: "Para hoje, senhor, há duas tarefas: às 15:30, entregar relatório; e estudar NoSQL."
 */
export function resumoDoDia(tarefas: Tarefa[], data: string, agora: string, tratamento: string): string {
  const hoje = agora.slice(0, 10);
  const doDia = pendentes(tarefas)
    .filter((t) => t.data === data && !(data === hoje && estaAtrasada(t, agora)))
    .sort(compararNoDia);
  const rotulo = descreverDia(data, hoje);
  const frases: string[] = [];
  if (doDia.length > 0) {
    frases.push(`Para ${rotulo}, ${tratamento}, há ${plural(doDia.length, 'tarefa', 'tarefas')}: ${citar(doDia.map(itemDoDia))}.`);
  } else {
    frases.push(`Nada marcado para ${rotulo}, ${tratamento}.`);
  }
  if (data === hoje) {
    const atr = fraseAtrasadas(atrasadas(tarefas, agora), doDia.length > 0 ? 'Há também' : 'Mas há');
    if (atr) frases.push(atr);
  }
  return frases.join(' ');
}

/** Resumo da semana: de hoje até domingo (ou a semana que vem inteira). */
export function resumoDaSemana(tarefas: Tarefa[], agora: string, tratamento: string, semanaQueVem = false): string {
  const hoje = agora.slice(0, 10);
  const segunda = inicioDaSemana(hoje);
  const de = semanaQueVem ? somarDias(segunda, 7) : hoje;
  const ate = semanaQueVem ? somarDias(segunda, 13) : somarDias(segunda, 6);
  const lista = pendentes(tarefas)
    .filter((t) => t.data !== null && t.data >= de && t.data <= ate && !estaAtrasada(t, agora))
    .sort(compararCronologico);
  const rotulo = semanaQueVem ? 'Na semana que vem' : 'Até o fim da semana';
  const frases: string[] = [];
  if (lista.length === 0) {
    frases.push(`Nada marcado ${semanaQueVem ? 'para a semana que vem' : 'até o fim da semana'}, ${tratamento}.`);
  } else {
    const itens = lista.map((t) => {
      const dia = t.data === hoje ? 'hoje' : t.data === somarDias(hoje, 1) ? 'amanhã' : DIAS_SEMANA[diaDaSemana(t.data!)]!;
      return `${dia}${t.hora ? ` às ${t.hora}` : ''}, ${tituloFalado(t.titulo)}`;
    });
    frases.push(`${rotulo}, ${tratamento}, há ${plural(lista.length, 'tarefa', 'tarefas')}: ${citar(itens)}.`);
  }
  if (!semanaQueVem) {
    const atr = fraseAtrasadas(atrasadas(tarefas, agora), lista.length > 0 ? 'Há também' : 'Mas há');
    if (atr) frases.push(atr);
  }
  return frases.join(' ');
}

/** A próxima tarefa pendente que ainda não passou. */
export function resumoProxima(tarefas: Tarefa[], agora: string, tratamento: string): string {
  const hoje = agora.slice(0, 10);
  const proxima = pendentes(tarefas)
    .filter((t) => t.data !== null && !estaAtrasada(t, agora))
    .sort(compararCronologico)[0];
  if (!proxima) return `Não há nada marcado pela frente, ${tratamento}.`;
  return `A próxima é ${tituloFalado(proxima.titulo)}, ${descreverQuando({ ...proxima, repeticao: 'nenhuma' }, hoje)}, ${tratamento}.`;
}

/** Só as atrasadas. */
export function resumoAtrasadas(tarefas: Tarefa[], agora: string, tratamento: string): string {
  const lista = atrasadas(tarefas, agora);
  if (lista.length === 0) return `Nenhuma tarefa atrasada, ${tratamento}.`;
  return `${tratamento[0]!.toUpperCase()}${tratamento.slice(1)}, há ${plural(lista.length, 'tarefa atrasada', 'tarefas atrasadas')}: ${citar(lista.map((t) => tituloFalado(t.titulo)))}.`;
}

/** "Agora são 14:00, senhor." */
export function falaHora(agora: string, tratamento: string): string {
  const hora = agora.slice(11, 16);
  return hora.startsWith('01:') ? `Agora é ${hora}, ${tratamento}.` : `Agora são ${hora}, ${tratamento}.`;
}

/** "Hoje é quarta-feira, 23 de dezembro de 2026, senhor." */
export function falaData(agora: string, tratamento: string): string {
  const data = agora.slice(0, 10);
  const [ano, mes, dia] = data.split('-').map(Number) as [number, number, number];
  return `Hoje é ${DIAS_SEMANA[diaDaSemana(data)]}, ${dia} de ${MESES[mes - 1]} de ${ano}, ${tratamento}.`;
}
