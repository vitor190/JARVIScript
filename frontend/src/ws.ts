// Cliente do WebSocket /ws: uma conexão para a tela toda, com reconexão simples.
import type { EventoServidor, MensagemJanela } from '../../shared/tipos';
import { obterConexao } from './api';

type TipoEvento = EventoServidor['tipo'];
type OuvinteEvento = (evento: EventoServidor) => void;
type OuvinteConexao = (conectado: boolean) => void;

const ESPERA_RECONEXAO_MS = 2000;

const ouvintes = new Map<TipoEvento, Set<OuvinteEvento>>();
const ouvintesConexao = new Set<OuvinteConexao>();
let iniciado = false;
let conectado = false;
let socketAtual: WebSocket | null = null;

function mudarConexao(valor: boolean): void {
  if (conectado === valor) return;
  conectado = valor;
  for (const ouvinte of ouvintesConexao) ouvinte(valor);
}

async function conectar(): Promise<void> {
  let socket: WebSocket;
  try {
    const { endereco, token } = await obterConexao();
    const url = `${endereco.replace(/^http/, 'ws')}/ws?token=${encodeURIComponent(token)}`;
    socket = new WebSocket(url);
  } catch {
    setTimeout(() => void conectar(), ESPERA_RECONEXAO_MS);
    return;
  }
  socketAtual = socket;
  socket.onopen = () => mudarConexao(true);
  socket.onmessage = (mensagem) => {
    let evento: EventoServidor;
    try {
      evento = JSON.parse(String(mensagem.data)) as EventoServidor;
    } catch {
      return;
    }
    for (const ouvinte of ouvintes.get(evento.tipo) ?? []) ouvinte(evento);
  };
  socket.onclose = () => {
    if (socketAtual === socket) socketAtual = null;
    mudarConexao(false);
    setTimeout(() => void conectar(), ESPERA_RECONEXAO_MS);
  };
}

function iniciar(): void {
  if (iniciado) return;
  iniciado = true;
  void conectar();
}

/** Escuta um evento do backend (ex.: `tarefas` = recarregar, `aviso` = mostrar texto). Devolve a função que para de escutar. */
export function ouvirEvento<T extends TipoEvento>(
  tipo: T,
  ouvinte: (evento: Extract<EventoServidor, { tipo: T }>) => void,
): () => void {
  iniciar();
  let lista = ouvintes.get(tipo);
  if (!lista) ouvintes.set(tipo, (lista = new Set()));
  const generico = ouvinte as OuvinteEvento;
  lista.add(generico);
  return () => lista.delete(generico);
}

/** Manda uma mensagem ao backend (ex.: `parar`, `fimFala`). Sem conexão, ela se perde. */
export function enviarMensagem(mensagem: MensagemJanela): void {
  if (socketAtual?.readyState === WebSocket.OPEN) socketAtual.send(JSON.stringify(mensagem));
}

/** Acima disso esperando para sair, o quadro de áudio é descartado (a conexão está lenta ou presa). */
const LIMITE_FILA_AUDIO = 256 * 1024;

/** Manda um quadro de áudio do microfone (PCM 16 bits, mono, 16 kHz). Sem conexão, ele se perde. */
export function enviarAudio(quadro: ArrayBuffer): void {
  if (socketAtual?.readyState !== WebSocket.OPEN || socketAtual.bufferedAmount > LIMITE_FILA_AUDIO) return;
  socketAtual.send(quadro);
}

/** Avisa quando a conexão abre (true) ou cai (false). Chama logo com o valor atual. */
export function ouvirConexao(ouvinte: OuvinteConexao): () => void {
  iniciar();
  ouvintesConexao.add(ouvinte);
  ouvinte(conectado);
  return () => ouvintesConexao.delete(ouvinte);
}
