// Voz do Jarvis (seção 5.4): carrega a voz Piper (sherpa-onnx-node, offline) sem travar a abertura,
// fala as respostas do assistente e os lembretes, e a saudação ao abrir. A síntese roda aqui no backend,
// com as APIs assíncronas: a tela nunca congela. Sem a voz própria, a janela fala com `speechSynthesis`.
// O evento `aviso` (ex.: "Respondi sem IA") nunca é falado.
import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { createRequire } from 'node:module';
import type { EstadoJarvis, FonteResposta, MensagemJanela } from '../../../shared/tipos.js';
import { ConfigService } from '../config/config.service.js';
import { EventosJarvis } from '../eventos.js';
import type { AvisoLembrete } from '../eventos.js';
import { RELOGIO } from '../relogio.js';
import type { Relogio } from '../relogio.js';
import { caminhosModelos, faltando, PASTA_MODELOS } from './caminhosModelos.js';
import { FilaFalas } from './filaFalas.js';
import type { AudioGerado, Sintetizador } from './filaFalas.js';

/** O pedaço do `sherpa-onnx-node` 1.13.8 usado aqui (o pacote é CommonJS e sem tipos). */
interface OfflineTts {
  sampleRate: number;
  generateAsync(pedido: { text: string; sid: number; speed: number; enableExternalBuffer: boolean }): Promise<{
    samples: Float32Array;
    sampleRate: number;
  }>;
}
interface SherpaOnnx {
  OfflineTts: { createAsync(config: unknown): Promise<OfflineTts> };
}

/** Converte amostras float (-1 a 1) num WAV PCM 16 bits mono. */
export function paraWav(amostras: Float32Array, taxa: number): Buffer {
  const bytesDados = amostras.length * 2;
  const wav = Buffer.alloc(44 + bytesDados);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + bytesDados, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16); // tamanho do bloco fmt
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(taxa, 24);
  wav.writeUInt32LE(taxa * 2, 28); // bytes por segundo
  wav.writeUInt16LE(2, 32); // bytes por amostra
  wav.writeUInt16LE(16, 34); // bits por amostra
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(bytesDados, 40);
  for (let i = 0; i < amostras.length; i++) {
    const v = Math.max(-1, Math.min(1, amostras[i]!));
    wav.writeInt16LE(Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), 44 + i * 2);
  }
  return wav;
}

/** Motor Piper: uma geração por vez (o mesmo objeto nativo não é usado em paralelo). */
class MotorPiper implements Sintetizador {
  private fila: Promise<unknown> = Promise.resolve();

  constructor(private readonly tts: OfflineTts) {}

  gerar(frase: string, velocidade: number): Promise<AudioGerado> {
    const tarefa = this.fila.then(async () => {
      // [testado] No Electron, enableExternalBuffer precisa ser false.
      const { samples, sampleRate } = await this.tts.generateAsync({ text: frase, sid: 0, speed: velocidade, enableExternalBuffer: false });
      if (samples.length === 0) throw new Error(`a voz não gerou áudio para "${frase}"`);
      return { wav: paraWav(samples, sampleRate), duracaoMs: (samples.length / sampleRate) * 1000 };
    });
    this.fila = tarefa.catch(() => undefined);
    return tarefa;
  }
}

/** "Bom dia", "Boa tarde" ou "Boa noite", pela hora. */
export function cumprimento(hora: number): string {
  if (hora >= 5 && hora < 12) return 'Bom dia';
  if (hora >= 12 && hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function textoSaudacao(hora: number, tratamento: string): string {
  return `${cumprimento(hora)}, ${tratamento}. Estou à disposição.`;
}

/** O que o Jarvis fala quando um lembrete toca (o mesmo texto da notificação, dito por ele). */
export function falaDoLembrete(aviso: AvisoLembrete, tratamento: string): string {
  if (aviso.perdidos) {
    const n = aviso.tarefas.length;
    const quantos = n === 1 ? 'venceu um lembrete' : `venceram ${n} lembretes`;
    const tratado = tratamento.charAt(0).toUpperCase() + tratamento.slice(1);
    return `${tratado}, enquanto o computador estava desligado, ${quantos}: ${aviso.corpo.split('\n').join('; ')}.`;
  }
  const titulo = aviso.tarefas[0]?.titulo ?? aviso.titulo.replace(/^Lembrete:\s*/, '');
  return aviso.corpo ? `Lembrete, ${tratamento}: ${titulo}. ${aviso.corpo}.` : `Lembrete, ${tratamento}: ${titulo}.`;
}

@Injectable()
export class TtsService implements OnApplicationBootstrap, OnModuleDestroy {
  private estado: EstadoJarvis = 'carregando';
  private detalhe = 'carregando a voz…';
  /** Resolve com o motor pronto, ou null se a voz própria não carregou. */
  private carregamento: Promise<Sintetizador | null> | null = null;
  private saudou = false;
  /** As falas esperam a primeira janela abrir o /ws: antes disso o áudio não teria quem tocasse. */
  private liberarJanela!: () => void;
  private readonly janelaPronta = new Promise<void>((resolver) => (this.liberarJanela = resolver));
  private encerrado = false;
  readonly fila: FilaFalas;

  private readonly aoResponder = ({ texto }: { texto: string; fonte: FonteResposta }) => this.falar(texto);
  private readonly aoLembrar = (aviso: AvisoLembrete) => this.falar(falaDoLembrete(aviso, this.config.ajustes().tratamento));
  private readonly aoReceber = (mensagem: MensagemJanela) => {
    if (mensagem.tipo === 'parar') this.fila.parar();
    else if (mensagem.tipo === 'fimFala') this.fila.fimFala(mensagem.fala);
  };
  private readonly aoConectar = () => {
    this.liberarJanela();
    this.anunciarEstado();
    this.saudar();
  };
  /** Desligar a voz nos ajustes cala o que estiver tocando. */
  private readonly aoMudarConfig = () => {
    if (!this.config.ajustes().vozLigada && this.fila.falando) this.fila.parar();
  };

  constructor(
    @Inject(PASTA_MODELOS) private readonly pastaModelos: string | null,
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(RELOGIO) private readonly relogio: Relogio,
  ) {
    this.fila = new FilaFalas({
      liberada: () => this.janelaPronta,
      motor: () => this.motor(),
      enviar: (evento) => this.eventos.emit('janelas', evento),
      velocidade: () => this.config.ajustes().velocidade,
      aoMudar: (falando) => this.mudarEstado(falando ? 'falando' : 'dormindo', falando ? 'falando' : this.detalheParado()),
    });
    // Assinados já aqui: os lembretes perdidos são avisados durante a abertura, antes dos outros ganchos.
    this.eventos.on('resposta', this.aoResponder);
    this.eventos.on('lembrete', this.aoLembrar);
    this.eventos.on('daJanela', this.aoReceber);
    this.eventos.on('janelaConectou', this.aoConectar);
    this.eventos.on('config', this.aoMudarConfig);
  }

  onApplicationBootstrap(): void {
    // Não espera: a abertura segue enquanto a voz carrega (cerca de 2 s).
    void this.motor();
  }

  onModuleDestroy(): void {
    this.fila.parar();
    this.encerrado = true;
    this.eventos.off('resposta', this.aoResponder);
    this.eventos.off('lembrete', this.aoLembrar);
    this.eventos.off('daJanela', this.aoReceber);
    this.eventos.off('janelaConectou', this.aoConectar);
    this.eventos.off('config', this.aoMudarConfig);
  }

  /** true se a voz própria carregou; false se falhou ou não há modelos; null enquanto carrega. */
  vozPropria: boolean | null = null;

  /** Põe um texto na fila de falas, se a voz estiver ligada. Devolve o id da fala (ou null). */
  falar(texto: string, primeiro = false): number | null {
    if (this.encerrado || !this.config.ajustes().vozLigada) return null;
    return this.fila.falar(texto, primeiro);
  }

  /** Saudação ao abrir: uma vez por abertura, quando a primeira janela conecta, se estiver ligada. */
  saudar(): void {
    if (this.saudou) return;
    this.saudou = true;
    const { saudacao, tratamento } = this.config.ajustes();
    // Na frente da fila: se lembretes perdidos esperavam a janela, a saudação vem antes deles.
    if (saudacao) this.falar(textoSaudacao(this.relogio.agora().getHours(), tratamento), true);
  }

  private motor(): Promise<Sintetizador | null> {
    this.carregamento ??= this.carregar();
    return this.carregamento;
  }

  private async carregar(): Promise<Sintetizador | null> {
    this.mudarEstado('carregando', 'carregando a voz…');
    let motor: Sintetizador | null = null;
    // Sem pasta (testes): direto para a voz do Windows, sem aviso no log.
    if (this.pastaModelos) motor = await this.carregarPiper(this.pastaModelos);
    this.vozPropria = motor !== null;
    if (!this.fila.falando) this.mudarEstado('dormindo', this.detalheParado());
    return motor;
  }

  private async carregarPiper(pasta: string): Promise<Sintetizador | null> {
    try {
      const arquivos = caminhosModelos(pasta).falar;
      const ausentes = faltando(arquivos);
      if (ausentes.length > 0) throw new Error(`faltam arquivos da voz (rode "npm run modelos"): ${ausentes.join(', ')}`);
      const require = createRequire(import.meta.url);
      const sherpa = require('sherpa-onnx-node') as SherpaOnnx;
      const tts = await sherpa.OfflineTts.createAsync({
        model: {
          vits: { model: arquivos.modelo, tokens: arquivos.tokens, dataDir: arquivos.dadosEspeak },
          numThreads: 2,
          provider: 'cpu',
          debug: false,
        },
        maxNumSentences: 1,
      });
      return new MotorPiper(tts);
    } catch (erro) {
      console.warn(`[voz] Sem a voz própria, a janela vai falar com a voz do Windows: ${erro instanceof Error ? erro.message : erro}`);
      return null;
    }
  }

  private detalheParado(): string {
    return this.vozPropria === false ? 'pronto, com a voz do Windows' : 'pronto';
  }

  private mudarEstado(estado: EstadoJarvis, detalhe: string): void {
    this.estado = estado;
    this.detalhe = detalhe;
    this.anunciarEstado();
  }

  private anunciarEstado(): void {
    if (this.encerrado) return;
    this.eventos.emit('janelas', { tipo: 'estado', estado: this.estado, detalhe: this.detalhe });
  }
}
