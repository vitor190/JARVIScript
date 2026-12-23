// Extrai data, hora, repetição e antecedência de um pedido em português, sem IA.
// Função pura: recebe "agora" (AAAA-MM-DDTHH:MM) e devolve também o texto que sobrou (o título).
import { dataValida, diaDaSemana, ehDiaUtil, somarDias, somarMinutos, ultimoDiaDoMes } from '../datas.js';
import type { Repeticao } from '../tipos.js';
import { lerNumero } from './numeros.js';
import { dividir, juntarRestantes } from './texto.js';
import type { Palavra } from './texto.js';

export interface Tempo {
  /** AAAA-MM-DD ou null (não falou de dia). */
  data: string | null;
  /** HH:MM ou null (não falou de hora). */
  hora: string | null;
  repeticao: Repeticao | null;
  /** Antecedência do lembrete em minutos ("30 minutos antes"), ou null. */
  lembreteMin: number | null;
  /** true se a data e a hora vieram de "daqui a …" / "em …". */
  relativo: boolean;
  /** Achou alguma informação de tempo. */
  achou: boolean;
  /** O texto original sem os trechos de tempo. */
  resto: string;
}

export interface Duracao {
  minutos: number;
  /** Índice da primeira palavra depois da duração. */
  prox: number;
}

type Periodo = 'manha' | 'tarde' | 'noite' | 'madrugada';

const PERIODOS = new Set<string>(['manha', 'tarde', 'noite', 'madrugada']);

const DIAS_DA_SEMANA: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
};

const MESES: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
};

/** Palavras que vêm antes de uma data e saem do título junto com ela ("na sexta", "para o dia 5"). */
const ANTES_DA_DATA = new Set([
  'na', 'no', 'nas', 'nos', 'nesta', 'neste', 'nessa', 'nesse', 'esta', 'este', 'essa', 'esse',
  'proxima', 'proximo', 'para', 'pra', 'pro', 'ate', 'em', 'o', 'a', 'de', 'do', 'da', 'la', 'com',
]);
/** Palavras que vêm antes de uma hora ("para as 10h"). */
const ANTES_DA_HORA = new Set(['para', 'pra', 'ate', 'la', 'por', 'volta']);

const UNIDADES_MINUTO = new Set(['minuto', 'minutos', 'min', 'mins']);
const UNIDADES_HORA = new Set(['hora', 'horas', 'h', 'hs']);

function n(ps: Palavra[], k: number): string {
  return ps[k]?.n ?? '';
}

function doisDigitos(v: number): string {
  return String(v).padStart(2, '0');
}

// ───────────────────────── duração ─────────────────────────

/** Lê uma duração: "10 minutos", "meia hora", "uma hora e meia", "2 horas e 15 minutos", "3 dias", "1h30". */
export function lerDuracao(ps: Palavra[], k: number): Duracao | null {
  if (n(ps, k) === 'meia' && UNIDADES_HORA.has(n(ps, k + 1))) return { minutos: 30, prox: k + 2 };
  const formato = /^(\d{1,2})h(\d{2})?$/.exec(n(ps, k));
  let minutos: number;
  let prox: number;
  let emHoras = false;
  if (formato) {
    minutos = Number(formato[1]) * 60 + (formato[2] ? Number(formato[2]) : 0);
    prox = k + 1;
    emHoras = !formato[2];
  } else {
    const num = lerNumero(ps, k);
    if (!num) return null;
    const unidade = n(ps, num.prox);
    prox = num.prox + 1;
    if (UNIDADES_MINUTO.has(unidade)) minutos = num.valor;
    else if (UNIDADES_HORA.has(unidade)) {
      minutos = num.valor * 60;
      emHoras = true;
    } else if (unidade === 'dia' || unidade === 'dias') minutos = num.valor * 1440;
    else if (unidade === 'semana' || unidade === 'semanas') minutos = num.valor * 7 * 1440;
    else return null;
  }
  // "uma hora e meia", "duas horas e 15 minutos"
  if (emHoras && n(ps, prox) === 'e') {
    if (n(ps, prox + 1) === 'meia') return { minutos: minutos + 30, prox: prox + 2 };
    const extra = lerNumero(ps, prox + 1);
    if (extra && extra.valor < 60 && UNIDADES_MINUTO.has(n(ps, extra.prox))) {
      return { minutos: minutos + extra.valor, prox: extra.prox + 1 };
    }
  }
  return minutos > 0 ? { minutos, prox } : null;
}

// ───────────────────────── hora ─────────────────────────

interface HoraLida {
  h: number;
  m: number;
  periodo: Periodo | null;
  /** Não aplicar a regra "1 a 6 = tarde" (03:00 escrito com zero, meio-dia, meia-noite). */
  semRegra: boolean;
  prox: number;
}

function lerPeriodo(ps: Palavra[], k: number): { periodo: Periodo; prox: number } | null {
  if (['da', 'de', 'a', 'pela', 'na', 'nesta', 'esta', 'hoje'].includes(n(ps, k)) && PERIODOS.has(n(ps, k + 1))) {
    return { periodo: n(ps, k + 1) as Periodo, prox: k + 2 };
  }
  return null;
}

/**
 * Lê uma hora a partir de `k`. Com `gatilho` (veio depois de "às"), aceita um número solto;
 * sem gatilho, só formatos que já dizem que é hora ("15:30", "9h", "8 e meia da manhã", "meio-dia").
 */
function lerHora(ps: Palavra[], k: number, gatilho: boolean): HoraLida | null {
  const p = n(ps, k);
  if (!p) return null;
  let h: number;
  let m = 0;
  let prox: number;
  let forte = false;
  let semRegra = false;
  let formato: RegExpExecArray | null;
  if ((formato = /^(\d{1,2}):(\d{2})$/.exec(p))) {
    h = Number(formato[1]);
    m = Number(formato[2]);
    prox = k + 1;
    forte = true;
    semRegra = formato[1]!.length === 2 && formato[1]![0] === '0';
  } else if ((formato = /^(\d{1,2})hs?(\d{2})?(?:min)?$/.exec(p))) {
    h = Number(formato[1]);
    m = formato[2] ? Number(formato[2]) : 0;
    prox = k + 1;
    forte = true;
    semRegra = formato[1]!.length === 2 && formato[1]![0] === '0';
  } else if (p === 'meio-dia' || (p === 'meio' && n(ps, k + 1) === 'dia')) {
    h = 12;
    prox = p === 'meio-dia' ? k + 1 : k + 2;
    forte = true;
    semRegra = true;
  } else if (p === 'meia-noite' || (p === 'meia' && n(ps, k + 1) === 'noite')) {
    h = 0;
    prox = p === 'meia-noite' ? k + 1 : k + 2;
    forte = true;
    semRegra = true;
  } else {
    const num = lerNumero(ps, k);
    if (!num) return null;
    h = num.valor;
    prox = num.prox;
    semRegra = /^0\d$/.test(p);
    if (UNIDADES_HORA.has(n(ps, prox))) {
      prox++;
      forte = true;
    }
  }
  // Minutos: "e meia", "e 15", "e trinta minutos".
  if (n(ps, prox) === 'e') {
    if (n(ps, prox + 1) === 'meia') {
      m = 30;
      prox += 2;
      forte = true;
    } else if (gatilho || forte) {
      const minutos = lerNumero(ps, prox + 1);
      if (minutos && minutos.valor >= 1 && minutos.valor <= 59) {
        m = minutos.valor;
        prox = minutos.prox;
        if (UNIDADES_MINUTO.has(n(ps, prox))) prox++;
      }
    }
  }
  if (n(ps, prox) === 'em' && n(ps, prox + 1) === 'ponto') prox += 2;
  let periodo: Periodo | null = null;
  const per = lerPeriodo(ps, prox);
  if (per) {
    periodo = per.periodo;
    prox = per.prox;
    forte = true;
  }
  if (!gatilho && !forte) return null;
  if (h > 23 || m > 59) return null;
  return { h, m, periodo, semRegra, prox };
}

/** Aplica o período e a regra "hora de 1 a 6 sem período = tarde". */
function horaFinal(lida: HoraLida, periodoSolto: Periodo | null): string {
  let h = lida.h;
  const periodo = lida.periodo ?? periodoSolto;
  if (periodo === 'tarde' || periodo === 'noite') {
    if (h < 12) h += 12;
    else if (periodo === 'noite' && h === 12) h = 0;
  } else if (periodo === 'madrugada') {
    if (h === 12) h = 0;
  } else if (periodo === null && !lida.semRegra && h >= 1 && h <= 6) {
    h += 12;
  }
  return `${doisDigitos(h)}:${doisDigitos(lida.m)}`;
}

// ───────────────────────── datas ─────────────────────────

/** "segunda", "segunda-feira", "segunda feira", "segundas" (plural = toda semana). */
function lerDiaDaSemana(ps: Palavra[], k: number): { dia: number; plural: boolean; prox: number } | null {
  const m = /^(domingo|segunda|terca|quarta|quinta|sexta|sabado)(s)?(?:-feiras?)?$/.exec(n(ps, k));
  if (!m) return null;
  let prox = k + 1;
  if (n(ps, prox) === 'feira' || n(ps, prox) === 'feiras') prox++;
  if (n(ps, prox) === 'que' && n(ps, prox + 1) === 'vem') prox += 2;
  return { dia: DIAS_DA_SEMANA[m[1]!]!, plural: !!m[2], prox };
}

/** Próxima data (a partir de hoje, inclusive se `incluirHoje`) que cai no dia da semana. */
function proximoDiaDaSemana(hoje: string, dia: number, incluirHoje: boolean): string {
  let avanco = (dia - diaDaSemana(hoje) + 7) % 7;
  if (avanco === 0 && !incluirHoje) avanco = 7;
  return somarDias(hoje, avanco);
}

/** Próxima data com o dia do mês `dia` (hoje inclusive), pulando meses em que ele não existe. */
function proximoDiaDoMes(hoje: string, dia: number): string | null {
  let [ano, mes] = hoje.split('-').map(Number) as [number, number];
  for (let i = 0; i < 13; i++) {
    if (dia <= ultimoDiaDoMes(ano, mes)) {
      const data = `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
      if (data >= hoje) return data;
    }
    mes++;
    if (mes > 12) {
      mes = 1;
      ano++;
    }
  }
  return null;
}

/** Dia e mês sem ano: este ano, ou o próximo se já passou. */
function dataSemAno(hoje: string, dia: number, mes: number, ano: number | null): string | null {
  const anoHoje = Number(hoje.slice(0, 4));
  let data = `${ano ?? anoHoje}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
  if (ano === null && data < hoje) data = `${anoHoje + 1}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
  return dataValida(data) ? data : null;
}

/** "de janeiro", "de janeiro de 2027". */
function lerMes(ps: Palavra[], k: number): { mes: number; ano: number | null; prox: number } | null {
  if (n(ps, k) !== 'de' || !MESES[n(ps, k + 1)]) return null;
  const mes = MESES[n(ps, k + 1)]!;
  if (n(ps, k + 2) === 'de' && /^\d{4}$/.test(n(ps, k + 3))) return { mes, ano: Number(n(ps, k + 3)), prox: k + 4 };
  return { mes, ano: null, prox: k + 2 };
}

/** "dia 5", "dia vinte e cinco de janeiro", "25 de dezembro", "25/12", "25/12/2027". */
function lerData(ps: Palavra[], k: number, hoje: string): { data: string; prox: number } | null {
  const barra = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(n(ps, k));
  if (barra) {
    let ano = barra[3] ? Number(barra[3]) : null;
    if (ano !== null && ano < 100) ano += 2000;
    const data = dataSemAno(hoje, Number(barra[1]), Number(barra[2]), ano);
    return data ? { data, prox: k + 1 } : null;
  }
  const comDia = n(ps, k) === 'dia';
  const inicioNumero = comDia ? k + 1 : k;
  const num = lerNumero(ps, inicioNumero);
  if (!num || num.valor < 1 || num.valor > 31) return null;
  // "dia 9h" não é data; "dia 5 às 10h" é.
  if (UNIDADES_HORA.has(n(ps, num.prox)) || UNIDADES_MINUTO.has(n(ps, num.prox))) return null;
  const mes = lerMes(ps, num.prox);
  if (mes) {
    const data = dataSemAno(hoje, num.valor, mes.mes, mes.ano);
    return data ? { data, prox: mes.prox } : null;
  }
  if (!comDia) return null;
  const data = proximoDiaDoMes(hoje, num.valor);
  return data ? { data, prox: num.prox } : null;
}

// ───────────────────────── principal ─────────────────────────

/**
 * Extrai o tempo de um texto. `agora` = AAAA-MM-DDTHH:MM.
 * Trata: hoje, amanhã, depois de amanhã, dias da semana, "dia 5", "25/12", "vinte e cinco de janeiro",
 * horas ("às 3 da tarde", "19:30", "9h", "meio-dia", "8 e meia da manhã"), "daqui a 10 minutos",
 * repetições ("todo dia", "toda segunda", "dias úteis", "todo dia 5") e "30 minutos antes".
 */
export function extrairTempo(texto: string, agora: string): Tempo {
  const ps = dividir(texto);
  const usadas: boolean[] = ps.map(() => false);
  const hoje = agora.slice(0, 10);
  const horaAgora = agora.slice(11, 16);

  let data: string | null = null;
  let hora: HoraLida | null = null;
  let horaPronta: string | null = null;
  let repeticao: Repeticao | null = null;
  let lembreteMin: number | null = null;
  let relativo = false;
  let periodoSolto: Periodo | null = null;
  let diaSemanaRepete: number | null = null;
  let diaMesRepete: number | null = null;
  let achou = false;

  const marcar = (inicio: number, fim: number, antes: Set<string>) => {
    for (let j = inicio; j < fim; j++) usadas[j] = true;
    // Leva junto as preposições de antes ("na sexta", "para as 10h"), no máximo três.
    for (let j = inicio - 1, passos = 0; j >= 0 && passos < 3 && !usadas[j] && antes.has(ps[j]!.n); j--, passos++) {
      usadas[j] = true;
    }
    achou = true;
  };

  let k = 0;
  while (k < ps.length) {
    if (usadas[k]) {
      k++;
      continue;
    }
    const p = ps[k]!.n;

    // "daqui a 10 minutos", "em meia hora", "dentro de 2 horas"
    // ("de 8 em 8 horas" é intervalo, não "daqui a"; fica no título.)
    const intervalo = p === 'em' && n(ps, k - 2) === 'de' && lerNumero(ps, k - 1) !== null;
    if (intervalo) {
      const dur = lerDuracao(ps, k + 1);
      if (dur) {
        k = dur.prox;
        continue;
      }
    }
    if ((p === 'daqui' || p === 'em' || p === 'dentro') && !intervalo) {
      let j = k + 1;
      if ((p === 'daqui' && n(ps, j) === 'a') || (p === 'dentro' && n(ps, j) === 'de')) j++;
      const dur = lerDuracao(ps, j);
      if (dur && data === null && horaPronta === null) {
        const momento = somarMinutos(agora, dur.minutos);
        data = momento.slice(0, 10);
        if (dur.minutos % 1440 !== 0) horaPronta = momento.slice(11, 16);
        relativo = true;
        marcar(k, dur.prox, ANTES_DA_DATA);
        k = dur.prox;
        continue;
      }
    }

    // "30 minutos antes", "uma hora de antecedência"
    const antecedencia = lerDuracao(ps, k);
    if (antecedencia) {
      let fim = -1;
      if (n(ps, antecedencia.prox) === 'antes') fim = antecedencia.prox + 1;
      else if (n(ps, antecedencia.prox) === 'de' && n(ps, antecedencia.prox + 1) === 'antecedencia') fim = antecedencia.prox + 2;
      if (fim > 0) {
        lembreteMin = antecedencia.minutos;
        marcar(k, fim, ANTES_DA_DATA);
        k = fim;
        continue;
      }
    }

    // hoje, amanhã, depois de amanhã
    if (p === 'depois' && n(ps, k + 1) === 'de' && n(ps, k + 2) === 'amanha') {
      data ??= somarDias(hoje, 2);
      marcar(k, k + 3, ANTES_DA_DATA);
      k += 3;
      continue;
    }
    if (p === 'amanha' || p === 'hoje') {
      data ??= p === 'hoje' ? hoje : somarDias(hoje, 1);
      marcar(k, k + 1, ANTES_DA_DATA);
      k++;
      continue;
    }

    // Repetições
    if (p === 'diariamente' || p === 'semanalmente' || p === 'mensalmente') {
      repeticao ??= p === 'diariamente' ? 'diaria' : p === 'semanalmente' ? 'semanal' : 'mensal';
      marcar(k, k + 1, ANTES_DA_DATA);
      k++;
      continue;
    }
    if ((p === 'dias' && n(ps, k + 1) === 'uteis') || (p === 'dia' && n(ps, k + 1) === 'util') || (p === 'dias' && n(ps, k + 1) === 'de' && n(ps, k + 2) === 'semana')) {
      repeticao ??= 'dias_uteis';
      const fim = n(ps, k + 1) === 'de' ? k + 3 : k + 2;
      marcar(k, fim, new Set([...ANTES_DA_DATA, 'todos', 'todo', 'os', 'nos']));
      k = fim;
      continue;
    }
    if (p === 'de' && /^segunda/.test(n(ps, k + 1)) && n(ps, k + 2) === 'a' && /^sexta/.test(n(ps, k + 3))) {
      repeticao ??= 'dias_uteis';
      let fim = k + 4;
      if (n(ps, fim) === 'feira') fim++;
      marcar(k, fim, ANTES_DA_DATA);
      k = fim;
      continue;
    }
    if (p === 'todo' || p === 'toda' || p === 'todos' || p === 'todas') {
      let j = k + 1;
      if (['os', 'as', 'o', 'a'].includes(n(ps, j))) j++;
      const alvo = n(ps, j);
      const diaSemana = lerDiaDaSemana(ps, j);
      let fim = -1;
      if (alvo === 'dia' && lerNumero(ps, j + 1) && !UNIDADES_HORA.has(n(ps, lerNumero(ps, j + 1)!.prox))) {
        const num = lerNumero(ps, j + 1)!;
        if (num.valor >= 1 && num.valor <= 31) {
          repeticao ??= 'mensal';
          diaMesRepete = num.valor;
          fim = num.prox;
        }
      } else if (alvo === 'dia' || alvo === 'dias') {
        repeticao ??= 'diaria';
        fim = j + 1;
      } else if (alvo === 'semana' || alvo === 'semanas') {
        repeticao ??= 'semanal';
        fim = j + 1;
      } else if (alvo === 'mes' || alvo === 'meses') {
        repeticao ??= 'mensal';
        fim = j + 1;
      } else if (diaSemana) {
        repeticao ??= 'semanal';
        diaSemanaRepete = diaSemana.dia;
        fim = diaSemana.prox;
      } else if (PERIODOS.has(alvo)) {
        repeticao ??= 'diaria';
        periodoSolto ??= alvo as Periodo;
        fim = j + 1;
      }
      if (fim > 0) {
        marcar(k, fim, ANTES_DA_DATA);
        k = fim;
        continue;
      }
    }

    // Dia da semana: "sexta", "na sexta-feira", "nas segundas" (plural repete)
    const diaSemana = lerDiaDaSemana(ps, k);
    if (diaSemana) {
      if (diaSemana.plural) {
        repeticao ??= 'semanal';
        diaSemanaRepete = diaSemana.dia;
      } else {
        data ??= proximoDiaDaSemana(hoje, diaSemana.dia, false);
      }
      marcar(k, diaSemana.prox, ANTES_DA_DATA);
      k = diaSemana.prox;
      continue;
    }

    // Data: "dia 5", "25/12", "vinte e cinco de janeiro"
    const lida = lerData(ps, k, hoje);
    if (lida) {
      data ??= lida.data;
      marcar(k, lida.prox, ANTES_DA_DATA);
      k = lida.prox;
      continue;
    }

    // Hora com gatilho: "às 15h", "à uma da tarde", "ao meio-dia", "pras 10"
    if (['as', 'a', 'ao', 'pras', 'pelas', 'las'].includes(p)) {
      const h = lerHora(ps, k + 1, true);
      // "a" sozinho é ambíguo: só vale "à uma" ou formato que já é hora.
      const aceita = h && (p !== 'a' || h.h === 1 || h.periodo !== null || /[:h]|meio|meia/.test(n(ps, k + 1)));
      if (h && aceita) {
        hora ??= h;
        marcar(k, h.prox, ANTES_DA_HORA);
        k = h.prox;
        continue;
      }
    }
    // Hora sem gatilho: "15:30", "9h", "meio-dia", "8 e meia da manhã"
    const h = lerHora(ps, k, false);
    if (h) {
      hora ??= h;
      marcar(k, h.prox, ANTES_DA_HORA);
      k = h.prox;
      continue;
    }

    // Período solto: "amanhã de manhã", "hoje à noite"
    const per = lerPeriodo(ps, k);
    if (per) {
      periodoSolto ??= per.periodo;
      marcar(k, per.prox, ANTES_DA_DATA);
      k = per.prox;
      continue;
    }

    k++;
  }

  const horaTexto = horaPronta ?? (hora ? horaFinal(hora, periodoSolto) : null);

  // Repetição sem dia: começa hoje (ou amanhã, se a hora já passou), no dia certo da semana ou do mês.
  if (repeticao && data === null) {
    const base = horaTexto && horaTexto < horaAgora ? somarDias(hoje, 1) : hoje;
    if (diaSemanaRepete !== null) data = proximoDiaDaSemana(base, diaSemanaRepete, true);
    else if (diaMesRepete !== null) data = proximoDiaDoMes(base, diaMesRepete);
    else if (repeticao === 'dias_uteis') {
      data = base;
      while (!ehDiaUtil(data)) data = somarDias(data, 1);
    } else data = base;
  }

  return {
    data,
    hora: horaTexto,
    repeticao,
    lembreteMin,
    relativo,
    achou: achou || data !== null || horaTexto !== null || repeticao !== null,
    resto: juntarRestantes(texto, ps, usadas),
  };
}

/** Procura uma duração em qualquer lugar do texto ("adia 15 minutos"). Devolve os minutos e o texto sem ela. */
export function extrairDuracao(texto: string): { minutos: number; resto: string } | null {
  const ps = dividir(texto);
  for (let k = 0; k < ps.length; k++) {
    const dur = lerDuracao(ps, k);
    if (!dur) continue;
    const usadas = ps.map((_, j) => j >= k && j < dur.prox);
    // "por 15 minutos", "mais 15 minutos", "em 15 minutos"
    for (let j = k - 1; j >= 0 && ['por', 'mais', 'em', 'daqui', 'a', 'de'].includes(ps[j]!.n); j--) usadas[j] = true;
    return { minutos: dur.minutos, resto: juntarRestantes(texto, ps, usadas) };
  }
  return null;
}
