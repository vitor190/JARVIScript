// Tocador da voz do Jarvis (seção 5.4): toca em ordem as frases que chegam pelo /ws (`audio`, em WAV),
// avisa o backend com `fimFala` quando a última frase de uma fala acaba e, sem a voz própria
// (`falaSistema`), fala com a voz do Windows (`speechSynthesis`). `pararAudio` (ou o botão "parar")
// corta na hora: a frase tocando para e o que estava na fila é descartado.
// Só a janela do widget toca (ela existe com o painel fechado); `nivelFala` dá o volume para o anel.
import { enviarMensagem, ouvirEvento } from '../ws';

type Item =
  | { tipo: 'wav'; fala: number; audio: Promise<AudioBuffer | null>; ultimo: boolean }
  | { tipo: 'sistema'; fala: number; texto: string; velocidade: number };

type OuvinteTocando = (tocando: boolean) => void;

let contexto: AudioContext | null = null;
/** Mede o volume do que está tocando (para o anel reagir à fala). */
let analisador: AnalyserNode | null = null;
let amostrasNivel: Float32Array<ArrayBuffer> | null = null;
/** Falando com a voz do Windows (sem áudio para medir). */
let falandoSistema = false;
let cadeia: Promise<void> = Promise.resolve();
/** Muda a cada parada: itens de antes dela são descartados. */
let geracao = 0;
let pendentes = 0;
let fonteAtual: AudioBufferSourceNode | null = null;
let encerrarAtual: (() => void) | null = null;
const ouvintesTocando = new Set<OuvinteTocando>();
let iniciado = false;

function avisarTocando(): void {
  for (const ouvinte of ouvintesTocando) ouvinte(pendentes > 0);
}

function obterContexto(): AudioContext {
  if (!contexto) {
    contexto = new AudioContext();
    analisador = contexto.createAnalyser();
    analisador.fftSize = 512;
    amostrasNivel = new Float32Array(analisador.fftSize);
    analisador.connect(contexto.destination);
  }
  if (contexto.state === 'suspended') void contexto.resume();
  return contexto;
}

/** Volume da fala agora, de 0 a 1. Na voz do Windows, que não dá para medir, um balanço suave. */
export function nivelFala(): number {
  if (falandoSistema) return 0.35 + 0.25 * Math.sin(performance.now() / 120);
  if (!fonteAtual || !analisador || !amostrasNivel) return 0;
  analisador.getFloatTimeDomainData(amostrasNivel);
  let soma = 0;
  for (const a of amostrasNivel) soma += a * a;
  return Math.min(1, Math.sqrt(soma / amostrasNivel.length) * 4);
}

function decodificar(base64: string): Promise<AudioBuffer | null> {
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return obterContexto()
    .decodeAudioData(bytes.buffer)
    .catch((erro: unknown) => {
      console.error('[voz] Áudio inválido:', erro);
      return null;
    });
}

function tocarBuffer(buffer: AudioBuffer): Promise<void> {
  return new Promise((resolver) => {
    const ctx = obterContexto();
    const fonte = ctx.createBufferSource();
    fonte.buffer = buffer;
    fonte.connect(analisador ?? ctx.destination);
    const fim = () => {
      if (fonteAtual === fonte) fonteAtual = null;
      encerrarAtual = null;
      resolver();
    };
    fonte.onended = fim;
    fonteAtual = fonte;
    encerrarAtual = fim;
    fonte.start();
  });
}

/** Voz do Windows, em português do Brasil se houver. */
function falarPeloSistema(texto: string, velocidade: number): Promise<void> {
  return new Promise((resolver) => {
    if (!('speechSynthesis' in window)) {
      console.error('[voz] Esta janela não tem speechSynthesis.');
      return resolver();
    }
    const fala = new SpeechSynthesisUtterance(texto);
    fala.lang = 'pt-BR';
    fala.rate = velocidade;
    const voz = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').toLowerCase() === 'pt-br');
    if (voz) fala.voice = voz;
    const fim = () => {
      falandoSistema = false;
      encerrarAtual = null;
      resolver();
    };
    fala.onstart = () => (falandoSistema = true);
    fala.onend = fim;
    fala.onerror = fim;
    encerrarAtual = fim;
    speechSynthesis.speak(fala);
  });
}

function enfileirar(item: Item): void {
  const minhaGeracao = geracao;
  pendentes++;
  avisarTocando();
  cadeia = cadeia.then(async () => {
    try {
      if (minhaGeracao !== geracao) return;
      if (item.tipo === 'wav') {
        const buffer = await item.audio;
        if (minhaGeracao !== geracao) return;
        if (buffer) await tocarBuffer(buffer);
        if (item.ultimo && minhaGeracao === geracao) enviarMensagem({ tipo: 'fimFala', fala: item.fala });
      } else {
        await falarPeloSistema(item.texto, item.velocidade);
        if (minhaGeracao === geracao) enviarMensagem({ tipo: 'fimFala', fala: item.fala });
      }
    } catch (erro) {
      console.error('[voz] Falha ao tocar:', erro);
    } finally {
      pendentes = Math.max(0, pendentes - 1);
      avisarTocando();
    }
  });
}

/** Para o som agora e descarta a fila desta janela (sem avisar o backend). */
export function pararAqui(): void {
  falandoSistema = false;
  geracao++;
  try {
    fonteAtual?.stop();
  } catch {
    // já tinha parado
  }
  fonteAtual = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  encerrarAtual?.();
  encerrarAtual = null;
}

/** Botão "parar": corta o som aqui na hora e pede ao backend para esvaziar a fila de falas. */
export function pararFala(): void {
  pararAqui();
  enviarMensagem({ tipo: 'parar' });
}

/** Avisa quando há (true) ou não (false) fala tocando ou esperando nesta janela. Chama logo com o valor atual. */
export function ouvirTocando(ouvinte: OuvinteTocando): () => void {
  ouvintesTocando.add(ouvinte);
  ouvinte(pendentes > 0);
  return () => ouvintesTocando.delete(ouvinte);
}

/** Liga o tocador (uma vez, na abertura da tela). */
export function iniciarTocador(): void {
  if (iniciado) return;
  iniciado = true;
  // A lista de vozes do Windows chega depois; pedir uma vez já a carrega.
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  ouvirEvento('audio', (e) => enfileirar({ tipo: 'wav', fala: e.fala, audio: decodificar(e.wav), ultimo: e.ultimo }));
  ouvirEvento('falaSistema', (e) => enfileirar({ tipo: 'sistema', fala: e.fala, texto: e.texto, velocidade: e.velocidade }));
  ouvirEvento('pararAudio', () => pararAqui());
}
