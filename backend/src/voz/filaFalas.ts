// Fila de falas (seção 5.4): uma fala por vez, gerada frase a frase. Cada frase pronta já vai para a janela
// (evento `audio`), enquanto a seguinte é gerada: a primeira toca logo. Depois da última, espera a janela
// avisar `fimFala`; se ela não avisar, segue sozinha após a duração do áudio + 2,5 s.
// Sem a voz própria, manda o texto inteiro em `falaSistema` (a janela usa a voz do Windows).
// `parar` esvazia a fila, descarta o que estava sendo gerado e manda `pararAudio`.
import type { EventoServidor } from '../../../shared/tipos.js';
import { frasesParaVoz } from './textoParaVoz.js';

export interface AudioGerado {
  /** WAV completo (cabeçalho + PCM 16 bits mono). */
  wav: Buffer;
  duracaoMs: number;
}

/** Quem transforma uma frase em áudio (o motor Piper; nos testes, um falso). */
export interface Sintetizador {
  gerar(frase: string, velocidade: number): Promise<AudioGerado>;
}

export type EventoFala = Extract<EventoServidor, { tipo: 'audio' | 'falaSistema' | 'pararAudio' }>;

export interface OpcoesFila {
  /** Espera o motor terminar de carregar; null = sem voz própria (a janela fala com `speechSynthesis`). */
  motor: () => Promise<Sintetizador | null>;
  /** Esperado antes de tirar cada fala da fila (ex.: até uma janela conectar). */
  liberada?: () => Promise<void>;
  /** Manda um evento às janelas. */
  enviar: (evento: EventoFala) => void;
  /** Velocidade atual da fala (0.5 a 2). */
  velocidade: () => number;
  /** Avisado quando a fila começa (true) e termina (false) de falar. */
  aoMudar?: (falando: boolean) => void;
  /** Folga depois da duração do áudio, se a janela não avisar o fim. Padrão 2,5 s. */
  folgaMs?: number;
  /** Duração estimada por caractere na voz do Windows (não dá para medir daqui). Padrão 100 ms. */
  msPorCaractereSistema?: number;
}

interface Pedido {
  id: number;
  frases: string[];
}

export const FOLGA_FIM_FALA_MS = 2_500;

export class FilaFalas {
  private readonly fila: Pedido[] = [];
  private proximoId = 1;
  /** Muda a cada `parar`: o que estava em andamento com a geração antiga é descartado. */
  private geracao = 0;
  private rodando = false;
  /** A fala cujo fim está sendo esperado, e como encerrar essa espera. */
  private esperando: { id: number; encerrar: () => void } | null = null;
  private readonly folgaMs: number;
  private readonly msPorCaractere: number;

  constructor(private readonly opcoes: OpcoesFila) {
    this.folgaMs = opcoes.folgaMs ?? FOLGA_FIM_FALA_MS;
    this.msPorCaractere = opcoes.msPorCaractereSistema ?? 100;
  }

  /** true enquanto há fala tocando, sendo gerada ou na fila. */
  get falando(): boolean {
    return this.rodando;
  }

  /** Põe um texto na fila (no fim, ou na frente com `primeiro`). Devolve o id da fala, ou null se não sobrou nada para falar. */
  falar(texto: string, primeiro = false): number | null {
    const frases = frasesParaVoz(texto);
    if (frases.length === 0) return null;
    const id = this.proximoId++;
    if (primeiro) this.fila.unshift({ id, frases });
    else this.fila.push({ id, frases });
    void this.processar();
    return id;
  }

  /** Corta na hora: esvazia a fila, descarta a geração em andamento e manda a janela parar o áudio. */
  parar(): void {
    this.geracao++;
    this.fila.length = 0;
    this.esperando?.encerrar();
    this.opcoes.enviar({ tipo: 'pararAudio' });
  }

  /** A janela terminou de tocar a fala `id`. */
  fimFala(id: number): void {
    if (this.esperando?.id === id) this.esperando.encerrar();
  }

  private async processar(): Promise<void> {
    if (this.rodando) return;
    this.rodando = true;
    this.opcoes.aoMudar?.(true);
    try {
      while (this.fila.length > 0) {
        await this.opcoes.liberada?.();
        const pedido = this.fila.shift();
        if (!pedido) break;
        try {
          await this.falarPedido(pedido, this.geracao);
        } catch (erro) {
          console.error('[voz] Falha ao falar:', erro);
        }
      }
    } finally {
      this.rodando = false;
      this.opcoes.aoMudar?.(false);
    }
  }

  private async falarPedido({ id, frases }: Pedido, geracao: number): Promise<void> {
    const motor = await this.opcoes.motor();
    if (geracao !== this.geracao) return;
    const velocidade = this.opcoes.velocidade();

    if (!motor) return this.falarPeloSistema(id, frases, velocidade, geracao);

    /** Quando o áudio enviado deve acabar de tocar, contando que a janela toca um atrás do outro. */
    let fimPrevisto = Date.now();
    for (let i = 0; i < frases.length; i++) {
      let audio: AudioGerado;
      try {
        audio = await motor.gerar(frases[i]!, velocidade);
      } catch (erro) {
        console.error('[voz] A voz própria falhou; usando a do Windows:', erro);
        if (geracao !== this.geracao) return;
        return this.falarPeloSistema(id, frases.slice(i), velocidade, geracao, Math.max(0, fimPrevisto - Date.now()));
      }
      if (geracao !== this.geracao) return;
      this.opcoes.enviar({ tipo: 'audio', fala: id, wav: audio.wav.toString('base64'), ultimo: i === frases.length - 1 });
      fimPrevisto = Math.max(fimPrevisto, Date.now()) + audio.duracaoMs;
    }
    await this.esperarFim(id, fimPrevisto - Date.now() + this.folgaMs);
  }

  private async falarPeloSistema(id: number, frases: string[], velocidade: number, geracao: number, jaNaFilaMs = 0): Promise<void> {
    if (geracao !== this.geracao) return;
    const texto = frases.join(' ');
    this.opcoes.enviar({ tipo: 'falaSistema', fala: id, texto, velocidade });
    const estimativa = (texto.length * this.msPorCaractere) / velocidade;
    await this.esperarFim(id, jaNaFilaMs + estimativa + this.folgaMs);
  }

  /** Espera `fimFala`, `parar` ou o tempo limite, o que vier primeiro. */
  private esperarFim(id: number, limiteMs: number): Promise<void> {
    return new Promise((resolver) => {
      const encerrar = () => {
        clearTimeout(temporizador);
        if (this.esperando?.id === id) this.esperando = null;
        resolver();
      };
      const temporizador = setTimeout(encerrar, Math.max(0, limiteMs));
      this.esperando = { id, encerrar };
    });
  }
}
