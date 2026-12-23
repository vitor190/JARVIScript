// Máquina de estados da conversa (seção 5.4). Pura: não conhece Nest, microfone nem voz. Recebe o que
// aconteceu (ouviu, clique, fala começou/terminou, resposta pronta, lembrete) e pede efeitos ao orquestrador
// (anunciar o estado, falar, pedir ao assistente, parar a fala). Relógio e temporizadores são injetados.
//
// carregando → dormindo ──"Jarvis" / clique / atalho──▶ ouvindo ──pedido──▶ pensando ──▶ falando ─┐
//                 ▲                                        │ 8 s em silêncio                      │
//                 └────────────────────────────────────────┴──────────────────────────────────────┘
//
// A espera de "duração do áudio + 2,5 s" quando a janela não avisa o fim da fala é da fila de falas
// (`FilaFalas`): para a máquina, a fala só termina quando a fila avisa (`falaTerminou`).
import type { EstadoJarvis } from '../../../shared/tipos.js';
import { normalizar } from '../../../shared/interpretador/texto.js';

/** Em *ouvindo*, sem ninguém falar por este tempo, volta a *dormindo*. */
export const SILENCIO_OUVINDO_MS = 8_000;
/** Depois de ele falar, o microfone segue ignorado por este tempo (para ele não ouvir a si mesmo). */
export const SURDO_DEPOIS_DA_FALA_MS = 250;

export interface Efeitos {
  /** Anunciar o estado às janelas. */
  anunciar(estado: EstadoJarvis, detalhe: string): void;
  /** Falar um texto (ex.: "Sim, senhor?" ou um lembrete que esperava). */
  falar(texto: string): void;
  /** Mandar o pedido falado ao assistente. A resposta volta por `resposta(texto)`. */
  pedir(texto: string): void;
  /** Cortar a fala em andamento (clique durante a fala). */
  pararFala(): void;
  /** Mostrar na tela o que foi ouvido (só falas que viraram conversa). */
  mostrarOuvido(texto: string, pedido: string): void;
}

export interface Temporizadores {
  /** Agora, em milissegundos. */
  agora(): number;
  /** Chama `fn` depois de `ms`; devolve como cancelar. */
  depois(ms: number, fn: () => void): () => void;
}

export const temporizadoresReais: Temporizadores = {
  agora: () => Date.now(),
  depois: (ms, fn) => {
    const t = setTimeout(fn, ms);
    t.unref?.();
    return () => clearTimeout(t);
  },
};

export interface Ouvido {
  /** O texto transcrito, inteiro. */
  texto: string;
  /** Se o nome "Jarvis" foi achado. */
  nome: boolean;
  /** O pedido sem o nome (vazio se só chamou). Sem o nome, ignorado. */
  pedido: string;
}

/** Frases que encerram a escuta sem chamar a IA: "deixa pra lá", "esquece", "cancela" (sozinhas). */
const RE_CANCELAR =
  /^(?:(?:ah|ai|ok|ta|nao|entao|jarvis)\s+)*(?:deixa\s+(?:pra|para|pa)\s+la|deixa\s+quieto|esquece|esqueca|cancela|cancele|cancelar|nada\s+nao|nao\s+e\s+nada)(?:\s+(?:isso|isto|entao|jarvis|obrigado|por\s+favor))*$/;

export function ehCancelar(texto: string): boolean {
  const limpo = normalizar(texto)
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return RE_CANCELAR.test(limpo);
}

export interface OpcoesMaquina {
  efeitos: Efeitos;
  temporizadores?: Temporizadores;
  /** Como chamar o Vitor ("senhor"). Lido a cada uso. */
  tratamento?: () => string;
}

export class MaquinaConversa {
  private _estado: EstadoJarvis = 'carregando';
  /** A voz terminou de carregar (sai de *carregando*). */
  private carregado = false;
  private vozPropria: boolean | null = null;
  /** A fila de falas está tocando ou gerando (avisado por `falaComecou`/`falaTerminou`). */
  private falandoFila = false;
  /** Microfone ignorado até este instante (250 ms depois da última fala). */
  private surdoAte = 0;
  /** Um pedido falado foi ao assistente e a resposta ainda não voltou. */
  private aguardando = false;
  /** A resposta ao pedido falado terminou em "?": depois da fala, volta a *ouvindo*. */
  private continuar = false;
  private cancelarSilencio: (() => void) | null = null;
  /** Lembretes que tocaram no meio da conversa: falados quando ela volta a *dormindo*. */
  private readonly lembretes: string[] = [];
  private readonly efeitos: Efeitos;
  private readonly tempo: Temporizadores;
  private readonly tratamento: () => string;

  constructor(opcoes: OpcoesMaquina) {
    this.efeitos = opcoes.efeitos;
    this.tempo = opcoes.temporizadores ?? temporizadoresReais;
    this.tratamento = opcoes.tratamento ?? (() => 'senhor');
  }

  get estado(): EstadoJarvis {
    return this._estado;
  }

  /** Quantos lembretes esperam a conversa terminar. */
  get lembretesEsperando(): number {
    return this.lembretes.length;
  }

  /** O microfone vale agora? Só em *dormindo* ou *ouvindo*, sem fala tocando e 250 ms depois dela. */
  microfoneAberto(): boolean {
    if (this._estado !== 'dormindo' && this._estado !== 'ouvindo') return false;
    return !this.falandoFila && this.tempo.agora() >= this.surdoAte;
  }

  detalhe(estado: EstadoJarvis = this._estado): string {
    switch (estado) {
      case 'carregando':
        return 'carregando a voz…';
      case 'dormindo':
        return this.vozPropria === false ? 'pronto, com a voz do Windows' : 'pronto';
      case 'ouvindo':
        return 'ouvindo…';
      case 'pensando':
        return 'pensando…';
      case 'falando':
        return 'falando';
      case 'mudo':
        return 'microfone silenciado';
    }
  }

  /** Anuncia o estado atual de novo (ex.: uma janela acabou de conectar). */
  anunciar(): void {
    this.efeitos.anunciar(this._estado, this.detalhe());
  }

  // ── Entradas ────────────────────────────────────────────────────────────────

  /** A voz terminou de carregar (com a voz própria ou não). */
  vozPronta(vozPropria: boolean): void {
    this.vozPropria = vozPropria;
    this.carregado = true;
    if (this._estado === 'carregando') this.irPara(this.falandoFila ? 'falando' : 'dormindo');
  }

  /** A fila de falas começou a falar. */
  falaComecou(): void {
    this.falandoFila = true;
    this.pararSilencio();
    if (this._estado === 'dormindo' || this._estado === 'pensando') this.irPara('falando');
  }

  /** A fila de falas terminou (fim avisado pela janela, tempo limite ou parada). */
  falaTerminou(): void {
    this.falandoFila = false;
    this.surdoAte = this.tempo.agora() + SURDO_DEPOIS_DA_FALA_MS;
    if (this._estado === 'falando') {
      const seguir = this.continuar && !this.aguardando;
      this.continuar = false;
      this.irPara(seguir ? 'ouvindo' : 'dormindo');
    } else if (this._estado === 'ouvindo') {
      this.iniciarSilencio();
    }
  }

  /** O microfone ouviu e transcreveu um trecho. */
  ouviu({ texto, nome, pedido }: Ouvido): void {
    if (!this.microfoneAberto()) return;
    if (this._estado === 'dormindo') {
      // Sem o nome: descartado, sem mostrar nem registrar.
      if (!nome) return;
      this.efeitos.mostrarOuvido(texto, pedido);
      if (pedido.trim() === '') return this.chamado();
      return this.receberPedido(pedido);
    }
    // Ouvindo: não precisa do nome de novo.
    const oPedido = (nome ? pedido : texto).trim();
    if (nome && oPedido === '') {
      this.efeitos.mostrarOuvido(texto, pedido);
      return this.chamado();
    }
    if (oPedido === '') return;
    this.efeitos.mostrarOuvido(texto, oPedido);
    this.receberPedido(oPedido);
  }

  /** O detector ainda ouve alguém falando: em *ouvindo*, o silêncio recomeça a contar. */
  vozNoMicrofone(): void {
    if (this._estado === 'ouvindo' && this.microfoneAberto()) this.iniciarSilencio();
  }

  /** Clique no botão "falar"/widget ou atalho. */
  ativar(): void {
    switch (this._estado) {
      case 'dormindo':
        return this.irPara('ouvindo');
      case 'ouvindo':
        if (!this.falandoFila) this.iniciarSilencio();
        return;
      case 'falando':
        // Interrompe e passa a ouvir. A fila avisa o fim (falaTerminou) logo depois do corte.
        this.continuar = false;
        this.irPara('ouvindo');
        this.efeitos.pararFala();
        return;
      default:
        // carregando, pensando e mudo: o clique não muda nada.
        return;
    }
  }

  /** Botão "parar" da janela: a fila já corta a fala; a conversa não continua. */
  parar(): void {
    this.continuar = false;
    if (this._estado === 'ouvindo') this.irPara('dormindo');
  }

  /** Silenciar (true) ou voltar a ouvir (false). */
  mudo(valor: boolean): void {
    if (valor) {
      if (this._estado === 'mudo') return;
      this.continuar = false;
      this.irPara('mudo');
      return;
    }
    if (this._estado !== 'mudo') return;
    if (!this.carregado) this.irPara('carregando');
    else this.irPara(this.falandoFila ? 'falando' : 'dormindo');
  }

  /** O assistente respondeu ao pedido falado (o texto da fala). */
  resposta(texto: string): void {
    if (!this.aguardando) return;
    this.aguardando = false;
    this.continuar = this._estado !== 'mudo' && texto.trim().endsWith('?');
    // Ainda pensando = nada foi falado (voz desligada): segue direto.
    if (this._estado === 'pensando') {
      const seguir = this.continuar;
      this.continuar = false;
      this.irPara(seguir ? 'ouvindo' : 'dormindo');
    }
  }

  /** Um lembrete tocou: fora de conversa é falado já; no meio dela, espera voltar a *dormindo*. */
  lembrete(texto: string): void {
    if (this._estado === 'carregando' || this._estado === 'dormindo' || this._estado === 'mudo') {
      this.efeitos.falar(texto);
    } else {
      this.lembretes.push(texto);
    }
  }

  // ── Internos ────────────────────────────────────────────────────────────────

  /** Só o nome: "Sim, senhor?" e passa a ouvir. */
  private chamado(): void {
    this.irPara('ouvindo');
    this.efeitos.falar(`Sim, ${this.tratamento()}?`);
  }

  private receberPedido(pedido: string): void {
    if (ehCancelar(pedido)) {
      this.continuar = false;
      return this.irPara('dormindo');
    }
    this.aguardando = true;
    this.continuar = false;
    this.irPara('pensando');
    this.efeitos.pedir(pedido);
  }

  private irPara(estado: EstadoJarvis): void {
    this.pararSilencio();
    const mudou = estado !== this._estado;
    this._estado = estado;
    if (mudou) this.efeitos.anunciar(estado, this.detalhe(estado));
    if (estado === 'ouvindo' && !this.falandoFila) this.iniciarSilencio();
    if (estado === 'dormindo' && this.lembretes.length > 0) {
      const esperando = this.lembretes.splice(0);
      for (const texto of esperando) this.efeitos.falar(texto);
    }
  }

  private iniciarSilencio(): void {
    this.pararSilencio();
    this.cancelarSilencio = this.tempo.depois(SILENCIO_OUVINDO_MS, () => {
      this.cancelarSilencio = null;
      if (this._estado === 'ouvindo') this.irPara('dormindo');
    });
  }

  private pararSilencio(): void {
    this.cancelarSilencio?.();
    this.cancelarSilencio = null;
  }
}
