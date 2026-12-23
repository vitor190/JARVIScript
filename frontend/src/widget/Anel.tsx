// O anel de voz em latão (seção 6): o elemento marcante. Cada estado tem aparência própria; ouvindo e
// falando, ele reage ao volume real do microfone e da fala. Parado, não anima nada (e não gasta nada).
import { useEffect, useRef } from 'react';
import type { AparenciaAnel } from '../../../shared/widget';
import { nivelMic } from '../audio/captura';
import { nivelFala } from '../audio/tocador';

const movimentoReduzido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Anel({ aparencia }: { aparencia: AparenciaAnel }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    svg.style.setProperty('--nivel', '0');
    const medir = aparencia === 'ouvindo' ? nivelMic : aparencia === 'falando' ? nivelFala : null;
    if (!medir || movimentoReduzido()) return;
    let suave = 0;
    let quadro = 0;
    const passo = () => {
      const alvo = medir();
      // Sobe na hora e desce devagar: o anel acompanha a voz sem tremer.
      suave = alvo > suave ? alvo : suave * 0.88 + alvo * 0.12;
      svg.style.setProperty('--nivel', suave.toFixed(3));
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [aparencia]);

  return (
    <svg ref={ref} className={`anel anel-${aparencia}`} viewBox="0 0 96 96" width="96" height="96" aria-hidden="true">
      <circle className="anel-fundo" cx="48" cy="48" r="31" />
      <circle className="anel-halo" cx="48" cy="48" r="40" />
      <circle className="anel-traco" cx="48" cy="48" r="34" />
      {aparencia === 'mudo' && <line className="anel-risco" x1="33" y1="63" x2="63" y2="33" />}
    </svg>
  );
}
