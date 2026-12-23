// Captura do microfone (seção 5.4): getUserMedia com cancelamento de eco e redução de ruído, AudioWorklet
// que reamostra para 16 kHz em PCM 16 bits, e envio dos quadros ao backend pelo /ws. Quem decide o que é
// fala, transcreve e procura o nome "Jarvis" é o backend; nada é gravado.
// Microfone negado, ausente ou desconectado: mostra o problema e a solução, avisa o backend (`erroMic`)
// e tenta de novo sozinho quando um aparelho de som é ligado.
import type { RespostaConfig } from '../../../shared/tipos';
import { chamarApi } from '../api';
import { enviarAudio, enviarMensagem, ouvirConexao, ouvirEvento } from '../ws';
// no-inline: um arquivo próprio, porque a CSP do app (script-src 'self') não aceita data: URL.
import urlWorklet from './worklet-16k.js?url&no-inline';

export type SituacaoMic =
  | { tipo: 'desligado'; motivo: string }
  | { tipo: 'abrindo' }
  | { tipo: 'ligado' }
  | { tipo: 'erro'; texto: string };

type OuvinteMic = (situacao: SituacaoMic) => void;

export const ERRO_BLOQUEADO =
  'O Windows bloqueou o microfone. Abra Configurações, Privacidade, Microfone e permita aplicativos da área de trabalho.';
export const ERRO_AUSENTE =
  'Nenhum microfone encontrado. Conecte um microfone (ou um fone com microfone): o Jarvis volta a ouvir sozinho.';
export const ERRO_OCUPADO =
  'O microfone não abriu: outro programa pode estar usando ele, ou o Windows bloqueou. Feche o programa que usa o microfone ou, em Configurações, Privacidade, Microfone, permita aplicativos da área de trabalho.';
export const ERRO_DESCONECTADO = 'O microfone foi desconectado. Conecte de novo: o Jarvis volta a ouvir sozinho.';

/** Problema e solução para cada erro do getUserMedia. */
export function textoErroMic(erro: unknown): string {
  const nome = erro instanceof DOMException || erro instanceof Error ? erro.name : '';
  if (nome === 'NotAllowedError' || nome === 'SecurityError' || nome === 'PermissionDeniedError') return ERRO_BLOQUEADO;
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError' || nome === 'DevicesNotFoundError') return ERRO_AUSENTE;
  if (nome === 'NotReadableError' || nome === 'AbortError' || nome === 'TrackStartError') return ERRO_OCUPADO;
  return `Não consegui abrir o microfone${nome ? ` (${nome})` : ''}. Confira se ele está conectado e, em Configurações, Privacidade, Microfone, permita aplicativos da área de trabalho.`;
}

interface Aberto {
  stream: MediaStream;
  contexto: AudioContext;
}

let situacao: SituacaoMic = { tipo: 'desligado', motivo: 'iniciando' };
const ouvintes = new Set<OuvinteMic>();
let aberto: Aberto | null = null;
/** Muda a cada abertura ou fechamento: resultados de tentativas antigas são descartados. */
let tentativa = 0;
let iniciado = false;
let preferencia: { modo: RespostaConfig['modoEscuta']; microfone: string | null } | null = null;

function mudar(nova: SituacaoMic): void {
  situacao = nova;
  for (const ouvinte of ouvintes) ouvinte(nova);
  if (nova.tipo === 'erro') enviarMensagem({ tipo: 'erroMic', texto: nova.texto });
}

function fechar(): void {
  tentativa++;
  if (!aberto) return;
  for (const faixa of aberto.stream.getTracks()) faixa.stop();
  void aberto.contexto.close().catch(() => undefined);
  aberto = null;
}

function criarContexto(): AudioContext {
  // Pedir 16 kHz direto deixa a reamostragem com o Chromium; se não der, o worklet reamostra.
  try {
    return new AudioContext({ sampleRate: 16000 });
  } catch {
    return new AudioContext();
  }
}

async function abrir(microfone: string | null): Promise<void> {
  fechar();
  const minha = tentativa;
  mudar({ tipo: 'abrindo' });
  if (!navigator.mediaDevices?.getUserMedia) return mudar({ tipo: 'erro', texto: ERRO_AUSENTE });

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
        // "ideal": se o microfone escolhido sumiu, usa o padrão do Windows em vez de falhar.
        ...(microfone ? { deviceId: { ideal: microfone } } : {}),
      },
    });
  } catch (erro) {
    if (minha === tentativa) mudar({ tipo: 'erro', texto: textoErroMic(erro) });
    return;
  }
  if (minha !== tentativa) {
    for (const faixa of stream.getTracks()) faixa.stop();
    return;
  }

  const contexto = criarContexto();
  aberto = { stream, contexto };
  try {
    await contexto.audioWorklet.addModule(urlWorklet);
    if (minha !== tentativa) return;
    const fonte = contexto.createMediaStreamSource(stream);
    const no = new AudioWorkletNode(contexto, 'jarvis-16k', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
    });
    no.port.onmessage = (e: MessageEvent<ArrayBuffer>) => enviarAudio(e.data);
    fonte.connect(no);
    // A saída fica em silêncio; ligar ao destino só mantém o processamento rodando.
    no.connect(contexto.destination);
    if (contexto.state === 'suspended') await contexto.resume();
  } catch (erro) {
    if (minha !== tentativa) return;
    console.error('[mic] Não consegui preparar o áudio:', erro);
    fechar();
    return mudar({
      tipo: 'erro',
      texto: 'Não consegui preparar o áudio do microfone. Feche e abra o Jarvis de novo; se continuar, reinicie o computador.',
    });
  }
  for (const faixa of stream.getAudioTracks()) {
    faixa.onended = () => {
      if (minha !== tentativa) return;
      fechar();
      mudar({ tipo: 'erro', texto: ERRO_DESCONECTADO });
    };
  }
  mudar({ tipo: 'ligado' });
}

/** Abre ou fecha o microfone conforme os ajustes (modo de escuta e microfone escolhido). */
async function aplicarAjustes(): Promise<void> {
  let config: RespostaConfig;
  try {
    config = await chamarApi<RespostaConfig>('/config');
  } catch {
    return; // sem backend agora: a reconexão do /ws chama de novo
  }
  const nova = { modo: config.modoEscuta, microfone: config.microfone };
  const mudou = !preferencia || preferencia.modo !== nova.modo || preferencia.microfone !== nova.microfone;
  preferencia = nova;
  if (nova.modo !== 'sempre') {
    fechar();
    return mudar({ tipo: 'desligado', motivo: 'modo "só pelo atalho": o microfone fica fechado' });
  }
  if (mudou || situacao.tipo === 'desligado') await abrir(nova.microfone);
}

/** Tenta abrir o microfone de novo (botão "Tentar de novo"). */
export function tentarDeNovo(): void {
  if (preferencia?.modo === 'atalho') return;
  void abrir(preferencia?.microfone ?? null);
}

/** Avisa quando a situação do microfone muda. Chama logo com o valor atual. */
export function ouvirMic(ouvinte: OuvinteMic): () => void {
  ouvintes.add(ouvinte);
  ouvinte(situacao);
  return () => ouvintes.delete(ouvinte);
}

/** Liga a captura (uma vez, na abertura da tela). */
export function iniciarCaptura(): void {
  if (iniciado) return;
  iniciado = true;
  ouvirEvento('config', () => void aplicarAjustes());
  ouvirConexao((conectado) => {
    if (!conectado) return;
    if (!preferencia) void aplicarAjustes();
    // O backend que acabou de conectar fica sabendo do problema que já existia.
    else if (situacao.tipo === 'erro') enviarMensagem({ tipo: 'erroMic', texto: situacao.texto });
  });
  // Microfone ligado ou trocado no Windows: tenta de novo se estava com problema.
  navigator.mediaDevices?.addEventListener('devicechange', () => {
    if (situacao.tipo === 'erro') tentarDeNovo();
  });
}
