// Widget (seção 6): o anel sempre no topo e, em conversa, o balão com o que foi entendido e a resposta.
// Clique: falar. Clique duplo: abrir o painel. Botão direito: menu. Arrastar: mover (a posição fica guardada).
// A janela nunca pega o foco do teclado; o estado vai para o leitor de tela por uma região viva.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { EstadoJarvis } from '../../../shared/tipos';
import { descreverWidget } from '../../../shared/widget';
import type { MicWidget } from '../../../shared/widget';
import { MOTIVO_ATALHO, MOTIVO_SILENCIADO, ouvirMic } from '../audio/captura';
import type { SituacaoMic } from '../audio/captura';
import { pararAqui } from '../audio/tocador';
import type { LayoutWidget } from '../jarvis';
import { enviarMensagem, ouvirConexao, ouvirEvento } from '../ws';
import { Anel } from './Anel';
import { Balao } from './Balao';
import type { ConteudoBalao } from './Balao';

/** Depois que a conversa acaba, o balão fica este tempo para dar tempo de ler. */
const BALAO_DEPOIS_MS = 8_000;
/** Até este tempo, um segundo clique vira clique duplo (abre o painel) em vez de falar. */
const ESPERA_CLIQUE_DUPLO_MS = 260;
/** Arrastar só começa depois de mover isto (um clique com a mão tremendo continua sendo clique). */
const LIMIAR_ARRASTO_PX = 5;

function micDoWidget(mic: SituacaoMic): MicWidget {
  if (mic.tipo !== 'desligado') return mic.tipo;
  if (mic.motivo === MOTIVO_ATALHO) return 'atalho';
  if (mic.motivo === MOTIVO_SILENCIADO) return 'silenciado';
  return 'desligado';
}

export function Widget() {
  const [conectado, setConectado] = useState(false);
  const [estado, setEstado] = useState<EstadoJarvis | null>(null);
  const [mic, setMic] = useState<SituacaoMic>({ tipo: 'desligado', motivo: '' });
  const [conversa, setConversa] = useState<ConteudoBalao | null>(null);
  const [layout, setLayout] = useState<LayoutWidget>({ lado: 'esquerda', vertical: 'topo' });
  const balao = useRef<HTMLDivElement>(null);
  const arrasto = useRef<{ x: number; y: number; movendo: boolean } | null>(null);
  const ignorarClique = useRef(false);
  const esperaClique = useRef<number | null>(null);

  useEffect(() => ouvirConexao(setConectado), []);
  useEffect(() => ouvirEvento('estado', (e) => setEstado(e.estado)), []);
  useEffect(() => ouvirMic(setMic), []);
  useEffect(() => ouvirEvento('transcricao', (e) => setConversa({ ouvido: e.texto, resposta: null })), []);
  useEffect(
    () => ouvirEvento('resposta', (e) => setConversa((c) => ({ ouvido: c?.ouvido ?? null, resposta: e.texto }))),
    [],
  );
  useEffect(() => window.jarvis.widget.aoMudarLayout(setLayout), []);

  // Conversa acabou (voltou a dormir ou foi silenciado): o balão some depois de um tempo.
  const emConversa = estado === 'ouvindo' || estado === 'pensando' || estado === 'falando';
  useEffect(() => {
    if (!conversa || emConversa) return;
    const t = window.setTimeout(() => setConversa(null), BALAO_DEPOIS_MS);
    return () => window.clearTimeout(t);
  }, [conversa, emConversa]);

  const erroMic = mic.tipo === 'erro' ? mic.texto : null;
  const comBalao = !!erroMic || !!conversa;

  // A janela cresce do tamanho do balão (e encolhe quando ele fecha), sem tirar o anel do lugar.
  useLayoutEffect(() => {
    const el = balao.current;
    if (!el) {
      void window.jarvis.widget.balao(null).then(setLayout);
      return;
    }
    const medir = () => {
      void window.jarvis.widget.balao({ largura: el.offsetWidth, altura: el.offsetHeight }).then(setLayout);
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [comBalao]);

  const { aparencia, texto } = descreverWidget(conectado, estado, micDoWidget(mic));

  const falar = () => {
    if (!conectado) return;
    // Durante a fala, corta o som aqui na hora; o backend para a fila e passa a ouvir.
    if (estado === 'falando') pararAqui();
    enviarMensagem({ tipo: 'ativar' });
  };

  const aoApertar = (e: PointerEvent<HTMLButtonElement>) => {
    ignorarClique.current = false;
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { x: e.screenX, y: e.screenY, movendo: false };
  };
  const aoMover = (e: PointerEvent<HTMLButtonElement>) => {
    const a = arrasto.current;
    if (!a) return;
    const dx = e.screenX - a.x;
    const dy = e.screenY - a.y;
    if (!a.movendo) {
      if (Math.hypot(dx, dy) < LIMIAR_ARRASTO_PX) return;
      a.movendo = true;
      window.jarvis.widget.arrastar('inicio');
    }
    window.jarvis.widget.arrastar('mover', dx, dy);
  };
  const aoSoltar = () => {
    const a = arrasto.current;
    arrasto.current = null;
    if (!a?.movendo) return;
    ignorarClique.current = true;
    window.jarvis.widget.arrastar('fim');
  };

  return (
    <div className={`widget lado-${layout.lado} vertical-${layout.vertical}`}>
      <button
        type="button"
        className="botao-anel"
        tabIndex={-1}
        aria-label={`${texto}. Clique para falar, clique duplo para abrir o painel, botão direito para o menu.`}
        title={texto}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        onClick={(e) => {
          if (ignorarClique.current) {
            ignorarClique.current = false;
            return;
          }
          if (e.detail > 1) return;
          esperaClique.current = window.setTimeout(() => {
            esperaClique.current = null;
            falar();
          }, ESPERA_CLIQUE_DUPLO_MS);
        }}
        onDoubleClick={() => {
          if (esperaClique.current !== null) window.clearTimeout(esperaClique.current);
          esperaClique.current = null;
          window.jarvis.widget.abrirPainel();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          window.jarvis.widget.menu();
        }}
      >
        <Anel aparencia={aparencia} />
      </button>
      {comBalao && <Balao ref={balao} conversa={conversa} erroMic={erroMic} aoFechar={() => setConversa(null)} />}
      <span className="so-leitor" role="status" aria-live="polite">
        {texto}
      </span>
    </div>
  );
}
