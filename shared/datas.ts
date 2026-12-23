// Funções puras de data e hora. Tudo no fuso local, como texto:
// data AAAA-MM-DD, hora HH:MM, momento AAAA-MM-DDTHH:MM.
// As contas usam Date.UTC só como calculadora de calendário, sem fuso.

const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_HORA = /^(\d{2}):(\d{2})$/;
const RE_MOMENTO = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Número de dias do mês (mes de 1 a 12). */
export function ultimoDiaDoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** true se o texto é AAAA-MM-DD e o dia existe no calendário (31/02 não existe). */
export function dataValida(texto: unknown): texto is string {
  if (typeof texto !== 'string') return false;
  const m = RE_DATA.exec(texto);
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return ano >= 1900 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= ultimoDiaDoMes(ano, mes);
}

/** true se o texto é HH:MM entre 00:00 e 23:59. */
export function horaValida(texto: unknown): texto is string {
  if (typeof texto !== 'string') return false;
  const m = RE_HORA.exec(texto);
  return !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59;
}

function partes(data: string): [number, number, number] {
  const m = RE_DATA.exec(data);
  if (!m) throw new Error(`Data inválida: ${data}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function deUtc(d: Date): string {
  return `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}-${doisDigitos(d.getUTCDate())}`;
}

/** Soma (ou subtrai) dias a uma data. */
export function somarDias(data: string, dias: number): string {
  const [ano, mes, dia] = partes(data);
  return deUtc(new Date(Date.UTC(ano, mes - 1, dia + dias)));
}

/**
 * Soma meses mantendo o dia; se o mês de destino for mais curto, cai no último dia dele.
 * `diaDesejado` permite voltar ao dia 31 depois de passar por um mês curto.
 */
export function somarMeses(data: string, meses: number, diaDesejado?: number): string {
  const [ano, mes, dia] = partes(data);
  const total = ano * 12 + (mes - 1) + meses;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  const alvo = diaDesejado ?? dia;
  return `${novoAno}-${doisDigitos(novoMes)}-${doisDigitos(Math.min(alvo, ultimoDiaDoMes(novoAno, novoMes)))}`;
}

/** Dia da semana: 0 = domingo … 6 = sábado. */
export function diaDaSemana(data: string): number {
  const [ano, mes, dia] = partes(data);
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
}

/** true de segunda a sexta. */
export function ehDiaUtil(data: string): boolean {
  const d = diaDaSemana(data);
  return d >= 1 && d <= 5;
}

/** O próximo dia útil depois da data (sexta → segunda). */
export function proximoDiaUtil(data: string): string {
  let d = somarDias(data, 1);
  while (!ehDiaUtil(d)) d = somarDias(d, 1);
  return d;
}

/** Dia do mês (1 a 31) de uma data. */
export function diaDoMes(data: string): number {
  return partes(data)[2];
}

/** Data local de um Date (AAAA-MM-DD). */
export function dataLocal(d: Date): string {
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
}

/** Hora local de um Date (HH:MM). */
export function horaLocal(d: Date): string {
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

/** Momento local de um Date (AAAA-MM-DDTHH:MM). */
export function momentoLocal(d: Date): string {
  return `${dataLocal(d)}T${horaLocal(d)}`;
}

/** Data e hora local com segundos (AAAA-MM-DDTHH:MM:SS), usado em criadaEm e concluidaEm. */
export function carimboLocal(d: Date): string {
  return `${momentoLocal(d)}:${doisDigitos(d.getSeconds())}`;
}

/** Junta data e hora num momento AAAA-MM-DDTHH:MM. */
export function juntar(data: string, hora: string): string {
  return `${data}T${hora}`;
}

/** Soma minutos a um momento AAAA-MM-DDTHH:MM (aceita negativos). */
export function somarMinutos(momento: string, minutos: number): string {
  const m = RE_MOMENTO.exec(momento);
  if (!m) throw new Error(`Momento inválido: ${momento}`);
  const [ano, mes, dia] = partes(m[1]!);
  const [h, min] = m[2]!.split(':').map(Number) as [number, number];
  const d = new Date(Date.UTC(ano, mes - 1, dia, h, min + minutos));
  return `${deUtc(d)}T${doisDigitos(d.getUTCHours())}:${doisDigitos(d.getUTCMinutes())}`;
}
