// Texto para a voz (seção 5.4): antes de sintetizar, tira marcação e emojis e escreve por extenso
// horas e datas ("15:30" → "15 e 30", "9h" → "9 horas", "00:00" → "meia-noite", "25/12" → "25 de dezembro").
// Os números ficam em algarismos: o conversor de fonemas da voz Piper (espeak-ng) os lê em português.
import { MESES } from '../../../shared/agenda.js';

const DIAS_ABREVIADOS: Record<string, string> = {
  dom: 'domingo',
  seg: 'segunda',
  ter: 'terça',
  qua: 'quarta',
  qui: 'quinta',
  sex: 'sexta',
  sab: 'sábado',
  'sáb': 'sábado',
};

/** Hora falada: 0 → "meia-noite", 12 → "meio-dia", 1 → "1 hora", 15 → "15 horas"; com minutos, "15 e 30". */
export function horaFalada(hora: number, minuto: number): string {
  const base = hora === 0 ? 'meia-noite' : hora === 12 ? 'meio-dia' : String(hora);
  if (minuto > 0) return `${base} e ${minuto}`;
  if (hora === 0 || hora === 12) return base;
  return hora === 1 ? '1 hora' : `${hora} horas`;
}

/** Data falada: "25 de dezembro", "primeiro de janeiro", com o ano se vier. Inválida → null. */
function dataFalada(dia: number, mes: number, ano?: string): string | null {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const nomeDia = dia === 1 ? 'primeiro' : String(dia);
  const base = `${nomeDia} de ${MESES[mes - 1]!.toLowerCase()}`;
  if (!ano) return base;
  const anoCompleto = ano.length === 2 ? `20${ano}` : ano;
  return `${base} de ${anoCompleto}`;
}

/** Remove marcação (Markdown simples, HTML, links), emojis e símbolos que a voz leria em voz alta. */
export function removerMarcacao(texto: string): string {
  return (
    texto
      // Links [texto](url) → texto; endereços soltos saem.
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      // Tags HTML.
      .replace(/<\/?[a-z][^>]*>/gi, '')
      // Blocos e trechos de código: fica o texto.
      .replace(/```[a-z]*\n?/gi, '')
      .replace(/`([^`]*)`/g, '$1')
      // Títulos, citações e marcadores de lista no começo da linha.
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*(?:[-*+•]|\d+[.)])\s+/gm, '')
      // Negrito, itálico e riscado.
      .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
      .replace(/(^|[^\w*])[*_](?=\S)([^*_\n]+?)[*_](?=$|[^\w*])/g, '$1$2')
      .replace(/[*_~#|]+/g, ' ')
      // Emojis, bandeiras, modificadores de cor, seletor de variação e o "junta-emoji".
      .replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F3FB}-\u{1F3FF}]|[\uFE0E\uFE0F\u200D\u20E3]/gu, '')
  );
}

/** Horas, datas e abreviações por extenso. */
export function porExtenso(texto: string): string {
  return (
    texto
      // "qua 23/12" (texto dos lembretes) → "quarta, 23/12" (a data vira extenso logo abaixo).
      .replace(/\b(dom|seg|ter|qua|qui|sex|s[áa]b)\.?\s+(?=\d{1,2}\/\d{1,2})/gi, (_t, dia: string) => `${DIAS_ABREVIADOS[dia.toLowerCase()] ?? dia}, `)
      // Datas: 25/12, 25/12/2026, 01/01/27.
      .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g, (trecho, d: string, m: string, a?: string) =>
        dataFalada(Number(d), Number(m), a) ?? trecho,
      )
      // Horas: 15:30, 09:05, 00:00, 15:30h.
      .replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?:h\b)?/g, (_t, h: string, m: string) => horaFalada(Number(h), Number(m)))
      // 9h, 9h30, 14 h, 9hs.
      .replace(/\b([01]?\d|2[0-3])\s?hs?(?:([0-5]\d)(?:min)?)?\b/gi, (_t, h: string, m?: string) =>
        horaFalada(Number(h), m ? Number(m) : 0),
      )
      // 10 min → 10 minutos.
      .replace(/\b(\d+)\s?min\b\.?/gi, (_t, n: string) => (n === '1' ? '1 minuto' : `${n} minutos`))
  );
}

/** Pontuação e espaços: "·" vira vírgula, quebras de linha viram fim de frase, reticências viram ponto. */
function arrumarPontuacao(texto: string): string {
  return texto
    .replace(/\s*[·•]\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/[“”"«»]/g, '')
    .replace(/[()[\]{}]/g, ', ')
    .replace(/…|\.{3,}/g, '.')
    .split(/\n+/)
    .map((linha) => linha.trim())
    .filter(Boolean)
    .map((linha) => (/[.!?:;,]$/.test(linha) ? linha : `${linha}.`))
    .join(' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/,(\s*,)+/g, ',')
    .replace(/([.!?;:]),/g, '$1')
    .replace(/,([.!?])/g, '$1')
    .replace(/^[\s,.;:]+/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Texto pronto para a voz, numa linha. */
export function textoParaVoz(texto: string): string {
  return arrumarPontuacao(porExtenso(removerMarcacao(texto)));
}

/** Frase muito curta junta com a seguinte, para a voz não picotar ("Sim. Anotado." fica junto). */
const FRASE_MINIMA = 12;

/** Divide em frases (depois de `.`, `!`, `?` ou `;`), para a primeira tocar logo. */
export function dividirFrases(texto: string): string[] {
  const pedacos = texto
    .split(/(?<=[.!?;])\s+/)
    .map((f) => f.trim())
    .filter((f) => /[\p{L}\p{N}]/u.test(f));
  const frases: string[] = [];
  for (const pedaco of pedacos) {
    const anterior = frases.at(-1);
    if (anterior !== undefined && anterior.length < FRASE_MINIMA) frases[frases.length - 1] = `${anterior} ${pedaco}`;
    else frases.push(pedaco);
  }
  return frases;
}

/** Texto limpo e já dividido em frases. Vazio se não sobrar nada para falar. */
export function frasesParaVoz(texto: string): string[] {
  return dividirFrases(textoParaVoz(texto));
}
