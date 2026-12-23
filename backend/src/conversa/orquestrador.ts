// Orquestrador da conversa (seção 5.4): liga a máquina de estados ao microfone (OuvirService), ao
// assistente (pedido falado), à fila de falas (TtsService), aos lembretes e às mensagens da janela
// (`ativar`, `parar`, `mudo`). Anuncia cada estado às janelas pelo evento `estado`.
import { Inject, Injectable } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import type { EstadoJarvis, MensagemJanela } from '../../../shared/tipos.js';
import { AssistenteService, PEDIDO_MAXIMO } from '../assistente/assistente.service.js';
import { ConfigService } from '../config/config.service.js';
import { EventosJarvis } from '../eventos.js';
import type { AvisoLembrete } from '../eventos.js';
import type { Ativacao } from '../voz/ativacao.js';
import { OuvirService } from '../voz/ouvir.service.js';
import { falaDoLembrete, TtsService } from '../voz/tts.service.js';
import { MaquinaConversa } from './maquina.js';

@Injectable()
export class OrquestradorConversa implements OnModuleDestroy {
  readonly maquina: MaquinaConversa;
  private encerrado = false;

  private readonly aoCarregarVoz = (vozPropria: boolean) => this.maquina.vozPronta(vozPropria);
  private readonly aoMudarFala = (falando: boolean) => (falando ? this.maquina.falaComecou() : this.maquina.falaTerminou());
  private readonly aoConectar = () => this.maquina.anunciar();
  private readonly aoLembrar = (aviso: AvisoLembrete) => this.maquina.lembrete(falaDoLembrete(aviso, this.config.ajustes().tratamento));
  private readonly aoReceber = (mensagem: MensagemJanela) => {
    if (mensagem.tipo === 'ativar') this.maquina.ativar();
    else if (mensagem.tipo === 'parar') this.maquina.parar();
    else if (mensagem.tipo === 'mudo') this.maquina.mudo(mensagem.valor);
  };

  constructor(
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
    @Inject(TtsService) private readonly tts: TtsService,
    @Inject(OuvirService) private readonly ouvir: OuvirService,
    @Inject(AssistenteService) private readonly assistente: AssistenteService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {
    this.maquina = new MaquinaConversa({
      tratamento: () => this.config.ajustes().tratamento,
      efeitos: {
        anunciar: (estado, detalhe) => this.anunciar(estado, detalhe),
        falar: (texto) => void this.tts.falar(texto),
        pedir: (texto) => void this.pedir(texto),
        pararFala: () => this.tts.fila.parar(),
        mostrarOuvido: (texto, pedido) => {
          if (!this.encerrado) this.eventos.emit('janelas', { tipo: 'transcricao', texto, pedido });
        },
      },
    });
    // A voz pode já ter carregado ou começado a falar (lembretes perdidos na abertura).
    if (this.tts.fila.falando) this.maquina.falaComecou();
    if (this.tts.vozPropria !== null) this.maquina.vozPronta(this.tts.vozPropria);

    this.ouvir.ouvinte = {
      aberto: () => this.maquina.microfoneAberto(),
      ouviu: (texto: string, ativacao: Ativacao | null) =>
        this.maquina.ouviu({ texto, nome: ativacao !== null, pedido: ativacao?.pedido ?? '' }),
      vozAgora: () => this.maquina.vozNoMicrofone(),
    };
    this.eventos.on('vozCarregada', this.aoCarregarVoz);
    this.eventos.on('falaFila', this.aoMudarFala);
    this.eventos.on('janelaConectou', this.aoConectar);
    this.eventos.on('lembrete', this.aoLembrar);
    this.eventos.on('daJanela', this.aoReceber);
  }

  onModuleDestroy(): void {
    this.encerrado = true;
    this.ouvir.ouvinte = null;
    this.maquina.mudo(true);
    this.eventos.off('vozCarregada', this.aoCarregarVoz);
    this.eventos.off('falaFila', this.aoMudarFala);
    this.eventos.off('janelaConectou', this.aoConectar);
    this.eventos.off('lembrete', this.aoLembrar);
    this.eventos.off('daJanela', this.aoReceber);
  }

  private anunciar(estado: EstadoJarvis, detalhe: string): void {
    if (!this.encerrado) this.eventos.emit('janelas', { tipo: 'estado', estado, detalhe });
  }

  /** Pedido falado: o assistente entende, executa, grava e emite `resposta` (que a fila fala). */
  private async pedir(texto: string): Promise<void> {
    let fala: string;
    try {
      const { resposta } = await this.assistente.pedir(texto.slice(0, PEDIDO_MAXIMO));
      fala = resposta.texto;
    } catch (erro) {
      // Nunca fica mudo nem finge: diz que não conseguiu.
      fala = `Desculpe, ${this.config.ajustes().tratamento}, não consegui atender o pedido.`;
      console.error('[conversa] Falha no pedido falado:', erro instanceof Error ? erro.message : String(erro));
      if (!this.encerrado) this.tts.falar(fala);
    }
    if (!this.encerrado) this.maquina.resposta(fala);
  }
}
