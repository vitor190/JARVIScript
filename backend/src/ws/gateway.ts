// WebSocket /ws: avisa as janelas quando os dados mudam (seção 5.3).
// Usa o pacote `ws` direto sobre o servidor HTTP do Nest, sem @nestjs/websockets.
import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer } from 'ws';
import type { RawData, WebSocket } from 'ws';
import type { EventoServidor, FonteResposta, MensagemJanela } from '../../../shared/tipos.js';
import { EventosJarvis } from '../eventos.js';
import type { AvisoLembrete } from '../eventos.js';
import { TOKEN_JARVIS, tokenConfere } from '../seguranca/token.js';

/** Chave de injeção das origens da tela autorizadas (as mesmas do CORS). */
export const ORIGENS_JARVIS = Symbol('ORIGENS_JARVIS');

export const CAMINHO_WS = '/ws';

@Injectable()
export class GatewayWs implements OnApplicationBootstrap, OnModuleDestroy {
  /** Quadros da janela são pequenos (100 ms de áudio, JSON curto): 1 MiB já sobra. */
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
  private servidor: Server | null = null;
  private readonly avisarTarefas = () => this.enviar({ tipo: 'tarefas' });
  private readonly avisarConfig = () => this.enviar({ tipo: 'config' });
  private readonly avisarLembrete = (aviso: AvisoLembrete) =>
    this.enviar({ tipo: 'aviso', texto: textoDoAviso(aviso) });
  private readonly avisarTexto = (texto: string) => this.enviar({ tipo: 'aviso', texto });
  private readonly avisarResposta = ({ texto, fonte }: { texto: string; fonte: FonteResposta }) =>
    this.enviar({ tipo: 'resposta', texto, fonte });
  private readonly repassar = (evento: EventoServidor) => this.enviar(evento);
  private readonly aoPedirUpgrade = (pedido: IncomingMessage, socket: Duplex, cabeca: Buffer) =>
    this.upgrade(pedido, socket, cabeca);

  constructor(
    @Inject(HttpAdapterHost) private readonly adaptador: HttpAdapterHost,
    @Inject(TOKEN_JARVIS) private readonly token: string,
    @Inject(ORIGENS_JARVIS) private readonly origens: string[],
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
  ) {}

  onApplicationBootstrap(): void {
    this.servidor = this.adaptador.httpAdapter.getHttpServer() as Server;
    this.servidor.on('upgrade', this.aoPedirUpgrade);
    this.eventos.on('tarefas', this.avisarTarefas);
    this.eventos.on('config', this.avisarConfig);
    this.eventos.on('lembrete', this.avisarLembrete);
    this.eventos.on('resposta', this.avisarResposta);
    this.eventos.on('aviso', this.avisarTexto);
    this.eventos.on('janelas', this.repassar);
  }

  onModuleDestroy(): void {
    this.servidor?.off('upgrade', this.aoPedirUpgrade);
    this.eventos.off('tarefas', this.avisarTarefas);
    this.eventos.off('config', this.avisarConfig);
    this.eventos.off('lembrete', this.avisarLembrete);
    this.eventos.off('resposta', this.avisarResposta);
    this.eventos.off('aviso', this.avisarTexto);
    this.eventos.off('janelas', this.repassar);
    for (const cliente of this.wss.clients) cliente.terminate();
    this.wss.close();
  }

  /** Quantas janelas estão conectadas (usado nos testes). */
  get conectados(): number {
    return this.wss.clients.size;
  }

  /** Manda um evento para todas as janelas conectadas. */
  enviar(evento: EventoServidor): void {
    const texto = JSON.stringify(evento);
    for (const cliente of this.wss.clients) {
      if (cliente.readyState === cliente.OPEN) cliente.send(texto);
    }
  }

  private upgrade(pedido: IncomingMessage, socket: Duplex, cabeca: Buffer): void {
    const url = new URL(pedido.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== CAMINHO_WS) return recusar(socket, 404, 'Not Found');
    if (!tokenConfere(url.searchParams.get('token'), this.token)) return recusar(socket, 401, 'Unauthorized');
    // Navegadores sempre mandam Origin: só a tela do próprio app pode abrir o /ws.
    const origem = pedido.headers.origin;
    if (origem !== undefined && !this.origens.includes(origem)) return recusar(socket, 403, 'Forbidden');
    this.wss.handleUpgrade(pedido, socket, cabeca, (cliente: WebSocket) => {
      cliente.on('error', () => cliente.terminate());
      cliente.on('message', (dados, binario) => {
        // Quadros binários: áudio do microfone, só na memória (nunca gravado).
        if (binario) return void this.eventos.emit('audioJanela', paraBuffer(dados));
        const mensagem = lerMensagemJanela(String(dados));
        if (mensagem) this.eventos.emit('daJanela', mensagem);
      });
      this.eventos.emit('janelaConectou');
    });
  }
}

/** Lê uma mensagem JSON da janela; devolve null se não for uma que o backend conhece. */
export function lerMensagemJanela(texto: string): MensagemJanela | null {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return null;
  }
  if (typeof dados !== 'object' || dados === null) return null;
  const { tipo, fala, valor, texto: textoErro } = dados as { tipo?: unknown; fala?: unknown; valor?: unknown; texto?: unknown };
  if (tipo === 'parar' || tipo === 'ativar') return { tipo };
  if (tipo === 'fimFala' && typeof fala === 'number' && Number.isInteger(fala)) return { tipo, fala };
  if (tipo === 'mudo' && typeof valor === 'boolean') return { tipo, valor };
  if (tipo === 'erroMic' && typeof textoErro === 'string' && textoErro.trim() !== '') {
    return { tipo, texto: textoErro.trim().slice(0, 300) };
  }
  return null;
}

function paraBuffer(dados: RawData): Buffer {
  if (Buffer.isBuffer(dados)) return dados;
  if (Array.isArray(dados)) return Buffer.concat(dados);
  return Buffer.from(dados);
}

/** O aviso numa linha só, para a tela: "Lembrete: Dentista · Hoje às 15:00". */
export function textoDoAviso(aviso: AvisoLembrete): string {
  const corpo = aviso.corpo.split('\n').join('; ');
  return corpo ? `${aviso.titulo} · ${corpo}` : aviso.titulo;
}

function recusar(socket: Duplex, status: number, texto: string): void {
  socket.end(`HTTP/1.1 ${status} ${texto}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}
