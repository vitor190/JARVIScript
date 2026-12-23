// Balão do widget (seção 6): em conversa, o que foi entendido e a resposta. Também mostra o problema do
// microfone, com a solução, para quem usa o Jarvis com o painel fechado. Clique fecha.
import type { Ref } from 'react';

export interface ConteudoBalao {
  ouvido: string | null;
  resposta: string | null;
}

interface Props {
  conversa: ConteudoBalao | null;
  erroMic: string | null;
  aoFechar(): void;
  ref?: Ref<HTMLDivElement>;
}

export function Balao({ conversa, erroMic, aoFechar, ref }: Props) {
  return (
    <div ref={ref} className="balao-widget" onClick={aoFechar} title="Clique para fechar">
      {erroMic && <p className="balao-widget-erro">{erroMic}</p>}
      {conversa?.ouvido && (
        <p>
          <span className="autor">Ouvi</span> {conversa.ouvido}
        </p>
      )}
      {conversa?.resposta && (
        <p>
          <span className="autor">Jarvis</span> {conversa.resposta}
        </p>
      )}
    </div>
  );
}
