// Moldura do painel (seção 6): topo com pedido e falar, abas Agenda, Conversa e Ajustes.
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ouvirConexao } from '../ws';
import { Agenda } from './Agenda/Agenda';

type Aba = 'agenda' | 'conversa' | 'ajustes';

const ABAS: { id: Aba; nome: string }[] = [
  { id: 'agenda', nome: 'Agenda' },
  { id: 'conversa', nome: 'Conversa' },
  { id: 'ajustes', nome: 'Ajustes' },
];

export function Painel() {
  const [aba, setAba] = useState<Aba>('agenda');
  const [conectado, setConectado] = useState(false);
  const botoes = useRef(new Map<Aba, HTMLButtonElement>());

  useEffect(() => ouvirConexao(setConectado), []);

  // Setas trocam de aba (padrão de abas acessíveis, ativação automática).
  const teclaNasAbas = (e: KeyboardEvent) => {
    const i = ABAS.findIndex((a) => a.id === aba);
    let j: number | null = null;
    if (e.key === 'ArrowRight') j = (i + 1) % ABAS.length;
    else if (e.key === 'ArrowLeft') j = (i + ABAS.length - 1) % ABAS.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = ABAS.length - 1;
    if (j === null) return;
    e.preventDefault();
    const nova = ABAS[j]!.id;
    setAba(nova);
    botoes.current.get(nova)?.focus();
  };

  return (
    <div className="painel">
      <header className="topo">
        <span className="marca">Jarvis</span>
        <span className={`estado ${conectado ? '' : 'estado-fora'}`} role="status">
          <span aria-hidden="true">○</span> {conectado ? 'conectado, sem voz por enquanto' : 'reconectando…'}
        </span>
        <input
          className="pedido"
          type="text"
          placeholder="Escreva um pedido…"
          aria-label="Escreva um pedido (chega numa próxima versão)"
          title="Os pedidos escritos chegam numa próxima versão. Por enquanto, use a Agenda."
          disabled
        />
        <button type="button" className="botao" disabled title="A voz chega numa próxima versão.">
          falar
        </button>
        <button
          type="button"
          className="botao"
          title="Encerra o Jarvis. Fechar a janela só a esconde: os lembretes continuam chegando."
          onClick={() => void window.jarvis.sair()}
        >
          Sair
        </button>
      </header>

      <nav className="abas" role="tablist" aria-label="Seções do painel" onKeyDown={teclaNasAbas}>
        {ABAS.map((a) => (
          <button
            key={a.id}
            ref={(el) => {
              if (el) botoes.current.set(a.id, el);
            }}
            type="button"
            role="tab"
            id={`aba-${a.id}`}
            aria-selected={aba === a.id}
            aria-controls={`painel-${a.id}`}
            tabIndex={aba === a.id ? 0 : -1}
            className="aba"
            onClick={() => setAba(a.id)}
          >
            {a.nome}
          </button>
        ))}
      </nav>

      <main className="conteudo" role="tabpanel" id={`painel-${aba}`} aria-labelledby={`aba-${aba}`}>
        {aba === 'agenda' && <Agenda />}
        {aba === 'conversa' && (
          <p className="vazio-aba">
            Aqui vai aparecer a conversa com o Jarvis. Ela chega numa próxima versão; por enquanto, use a Agenda.
          </p>
        )}
        {aba === 'ajustes' && (
          <p className="vazio-aba">Os ajustes (voz, IA, atalho) chegam numa próxima versão.</p>
        )}
      </main>
    </div>
  );
}
