// Contas do widget (seção 6): onde o anel fica na tela e como a janela cresce quando o balão abre.
// Funções puras, usadas pelo processo principal do Electron e testadas pelo `npm run teste`.

export interface Retangulo {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Ponto {
  x: number;
  y: number;
}

/** Lado do anel, em pixels de tela (DIP). */
export const TAMANHO_ANEL = 96;
/** Distância do anel até as bordas, na posição padrão. */
export const MARGEM_WIDGET = 24;
/** Espaço entre o anel e o balão. */
export const ESPACO_BALAO = 8;

function intersecao(a: Retangulo, b: Retangulo): number {
  const largura = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const altura = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return largura > 0 && altura > 0 ? largura * altura : 0;
}

function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.max(minimo, Math.min(valor, maximo));
}

/** Canto inferior direito da área útil (sem a barra de tarefas) do monitor principal. */
export function posicaoPadrao(principal: Retangulo, tamanho = TAMANHO_ANEL): Ponto {
  return {
    x: Math.round(principal.x + principal.width - tamanho - MARGEM_WIDGET),
    y: Math.round(principal.y + principal.height - tamanho - MARGEM_WIDGET),
  };
}

/**
 * Onde o anel deve ficar. A posição salva vale se o anel ainda aparece em algum monitor: ele é trazido
 * para dentro da área útil do monitor onde mais aparece. Se não aparece em nenhum (o monitor sumiu)
 * ou não há posição salva, vai para o canto inferior direito do monitor principal.
 */
export function posicaoNaTela(salva: Ponto | null, areas: Retangulo[], principal: Retangulo, tamanho = TAMANHO_ANEL): Ponto {
  if (!salva || !Number.isFinite(salva.x) || !Number.isFinite(salva.y)) return posicaoPadrao(principal, tamanho);
  const anel: Retangulo = { x: salva.x, y: salva.y, width: tamanho, height: tamanho };
  let melhor: Retangulo | null = null;
  let maior = 0;
  for (const area of areas) {
    const comum = intersecao(anel, area);
    if (comum > maior) {
      maior = comum;
      melhor = area;
    }
  }
  if (!melhor) return posicaoPadrao(principal, tamanho);
  return {
    x: Math.round(limitar(salva.x, melhor.x, melhor.x + melhor.width - tamanho)),
    y: Math.round(limitar(salva.y, melhor.y, melhor.y + melhor.height - tamanho)),
  };
}

export interface LayoutWidget {
  /** Retângulo da janela do widget (anel + balão). */
  janela: Retangulo;
  /** De que lado do anel o balão abre. */
  lado: 'esquerda' | 'direita';
  /** O balão se alinha pelo topo do anel (cresce para baixo) ou pela base (cresce para cima). */
  vertical: 'topo' | 'base';
}

/**
 * Janela do widget com o anel parado em `anel`. Sem balão, só o anel. Com balão, ele abre para o lado
 * em que há mais espaço (anel na metade direita do monitor: balão à esquerda) e cresce para baixo,
 * ou para cima se não couber. O anel nunca sai do lugar.
 */
export function layoutWidget(
  anel: Ponto,
  area: Retangulo,
  balao: { largura: number; altura: number } | null,
  tamanho = TAMANHO_ANEL,
): LayoutWidget {
  if (!balao) {
    return { janela: { x: anel.x, y: anel.y, width: tamanho, height: tamanho }, lado: 'esquerda', vertical: 'topo' };
  }
  const largura = Math.ceil(Math.max(0, balao.largura));
  const altura = Math.max(tamanho, Math.ceil(balao.altura));
  const lado = anel.x + tamanho / 2 > area.x + area.width / 2 ? 'esquerda' : 'direita';
  const vertical = anel.y + altura <= area.y + area.height ? 'topo' : 'base';
  const x = lado === 'esquerda' ? anel.x - ESPACO_BALAO - largura : anel.x;
  const y = vertical === 'topo' ? anel.y : anel.y + tamanho - altura;
  return { janela: { x, y, width: tamanho + ESPACO_BALAO + largura, height: altura }, lado, vertical };
}

/** Os estados da conversa e mais dois só da tela: sem conexão com o backend e sem microfone. */
export type AparenciaAnel = 'carregando' | 'dormindo' | 'ouvindo' | 'pensando' | 'falando' | 'mudo' | 'desconectado' | 'semMic';

/** O que o widget precisa saber do microfone: aberto, fechado pelo modo "só pelo atalho", com erro… */
export type MicWidget = 'ligado' | 'abrindo' | 'atalho' | 'silenciado' | 'desligado' | 'erro';

/**
 * Aparência do anel e texto para o leitor de tela em cada situação. Cada estado tem os dois distintos.
 * `estado` null = conectado, mas o backend ainda não disse o estado.
 */
export function descreverWidget(
  conectado: boolean,
  estado: 'carregando' | 'dormindo' | 'ouvindo' | 'pensando' | 'falando' | 'mudo' | null,
  mic: MicWidget,
): { aparencia: AparenciaAnel; texto: string } {
  if (!conectado) return { aparencia: 'desconectado', texto: 'Jarvis sem conexão com o serviço interno; tentando de novo' };
  switch (estado) {
    case null:
    case 'carregando':
      return { aparencia: 'carregando', texto: 'Jarvis carregando a voz' };
    case 'ouvindo':
      if (mic === 'erro') return { aparencia: 'semMic', texto: 'Jarvis quer ouvir, mas o microfone não abriu' };
      return { aparencia: 'ouvindo', texto: 'Jarvis ouvindo: pode falar' };
    case 'pensando':
      return { aparencia: 'pensando', texto: 'Jarvis pensando' };
    case 'falando':
      return { aparencia: 'falando', texto: 'Jarvis falando' };
    case 'mudo':
      return { aparencia: 'mudo', texto: 'Jarvis silenciado: o microfone está desligado' };
    case 'dormindo':
      if (mic === 'erro') return { aparencia: 'semMic', texto: 'Jarvis pronto, mas sem microfone' };
      if (mic === 'atalho') return { aparencia: 'dormindo', texto: 'Jarvis dormindo: clique no anel ou use o atalho para falar' };
      return { aparencia: 'dormindo', texto: 'Jarvis dormindo: diga "Jarvis" ou clique no anel' };
  }
}
