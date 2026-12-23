// Moldura do painel (seção 6): topo com pedido e falar, abas Agenda, Conversa e Ajustes; na primeira
// abertura, as boas-vindas no lugar de tudo.
// Quem ouve e fala é o widget; o painel manda `ativar`/`parar` e mostra o estado. Para sair: bandeja.
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import type { EstadoJarvis, RespostaConversa } from '../../../shared/tipos';
import { ouvirMic, tentarDeNovo } from '../audio/captura';
import type { SituacaoMic } from '../audio/captura';
import { chamarApi, textoDoErro } from '../api';
import { BoasVindas } from '../boasVindas/BoasVindas';
import { useConfig } from '../config';
import { enviarMensagem, ouvirConexao, ouvirEvento } from '../ws';
import { Agenda, ehAvisoSemIa } from './Agenda/Agenda';
import { Ajustes } from './Ajustes';
import { Conversa } from './Conversa';

type Aba = 'agenda' | 'conversa' | 'ajustes';

const ABAS: { id: Aba; nome: string }[] = [
  { id: 'agenda', nome: 'Agenda' },
  { id: 'conversa', nome: 'Conversa' },
  { id: 'ajustes', nome: 'Ajustes' },
];

/** Texto do estado no topo, com a situação do microfone quando ele está parado. */
function textoEstado(conectado: boolean, estado: { estado: EstadoJarvis; detalhe: string } | null, mic: SituacaoMic): string {
  if (!conectado) return 'reconectando…';
  if (!estado) return 'conectado';
  if (estado.estado === 'falando') return 'falando…';
  if (estado.estado !== 'dormindo') return estado.detalhe;
  if (mic.tipo === 'ligado') return `${estado.detalhe} · diga "Jarvis"`;
  if (mic.tipo === 'abrindo') return `${estado.detalhe} · abrindo o microfone…`;
  if (mic.tipo === 'erro') return `${estado.detalhe} · sem microfone`;
  return estado.detalhe;
}

export function Painel() {
  const [aba, setAba] = useState<Aba>('agenda');
  const [conectado, setConectado] = useState(false);
  const [estado, setEstado] = useState<{ estado: EstadoJarvis; detalhe: string } | null>(null);
  const botoes = useRef(new Map<Aba, HTMLButtonElement>());
  const [pedido, setPedido] = useState('');
  const [enviando, setEnviando] = useState(false);
  /** Última resposta, mostrada sob o topo fora da aba Conversa. */
  const [resposta, setResposta] = useState<{ texto: string; erro: boolean } | null>(null);
  /** Por que a última resposta veio sem IA (evento `aviso`), mostrado em qualquer aba. */
  const [avisoIa, setAvisoIa] = useState<string | null>(null);
  const [mic, setMic] = useState<SituacaoMic>({ tipo: 'desligado', motivo: '' });
  /** A última frase ouvida com o nome "Jarvis" (evento `transcricao`). */
  const [ouvido, setOuvido] = useState<string | null>(null);
  /** Muda a cada pedido enviado, para a aba Conversa recarregar. */
  const [versaoConversa, setVersaoConversa] = useState(0);
  const { config, alterar } = useConfig();

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const texto = pedido.trim();
    if (!texto || enviando) return;
    setEnviando(true);
    setAvisoIa(null);
    chamarApi<RespostaConversa>('/conversa', 'POST', { texto })
      .then((r) => {
        setPedido('');
        setResposta({ texto: r.resposta.texto, erro: false });
      })
      .catch((erro: unknown) => setResposta({ texto: `Não consegui enviar o pedido: ${textoDoErro(erro)}`, erro: true }))
      .finally(() => {
        setEnviando(false);
        setVersaoConversa((v) => v + 1);
      });
  };

  useEffect(() => ouvirConexao(setConectado), []);
  useEffect(() => ouvirEvento('estado', (e) => setEstado({ estado: e.estado, detalhe: e.detalhe })), []);
  useEffect(() => ouvirMic(setMic), []);
  useEffect(() => ouvirEvento('transcricao', (e) => setOuvido(e.texto)), []);
  // Respostas a pedidos falados também aparecem sob o topo (as escritas já chegam pelo POST).
  useEffect(() => ouvirEvento('resposta', (e) => setResposta({ texto: e.texto, erro: false })), []);
  const falando = estado?.estado === 'falando';
  useEffect(
    () =>
      ouvirEvento('aviso', (e) => {
        if (ehAvisoSemIa(e.texto)) setAvisoIa(e.texto);
      }),
    [],
  );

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

  // Primeira abertura (ou "Rever as boas-vindas"): os 3 passos ocupam o painel até serem concluídos.
  if (config && !config.boasVindasConcluidas) return <BoasVindas config={config} alterar={alterar} />;

  return (
    <div className="painel">
      <header className="topo">
        <span className="marca">Jarvis</span>
        <span className={`estado ${conectado ? '' : 'estado-fora'}`} role="status">
          <span aria-hidden="true">{falando ? '●' : '○'}</span> {textoEstado(conectado, estado, mic)}
        </span>
        <form className="form-pedido" onSubmit={enviar} aria-label="Pedido ao Jarvis">
          <input
            className="pedido"
            type="text"
            placeholder="Escreva um pedido…"
            aria-label="Escreva um pedido ao Jarvis e tecle Enter"
            title='Ex.: "me lembra de beber água às 16h", "o que tenho hoje?". Enter envia.'
            maxLength={500}
            value={pedido}
            onChange={(e) => setPedido(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setPedido('');
            }}
            aria-busy={enviando}
          />
        </form>
        {falando && (
          <button type="button" className="botao" title="Para a fala do Jarvis na hora." onClick={() => enviarMensagem({ tipo: 'parar' })}>
            parar
          </button>
        )}
        <button
          type="button"
          className="botao"
          disabled={!conectado}
          aria-pressed={estado?.estado === 'ouvindo'}
          title='Faz o Jarvis ouvir agora, sem precisar dizer "Jarvis". Durante a fala, interrompe e passa a ouvir.'
          onClick={() => enviarMensagem({ tipo: 'ativar' })}
        >
          falar
        </button>
      </header>

      <div className="resposta-topo" aria-live="polite">
        {mic.tipo === 'erro' && (
          <div className="aviso-ia aviso-mic" role="alert">
            <span>{mic.texto}</span>
            <button type="button" className="botao" onClick={tentarDeNovo}>
              Tentar de novo
            </button>
          </div>
        )}
        {ouvido && (
          <div className="balao balao-ouvido">
            <span className="autor">Ouvi</span>
            <span className="texto-balao">{ouvido}</span>
            <button type="button" className="botao-icone" aria-label="Fechar o que foi ouvido" onClick={() => setOuvido(null)}>
              ×
            </button>
          </div>
        )}
        {resposta && aba !== 'conversa' && (
          <div className={`balao ${resposta.erro ? 'balao-erro' : ''}`}>
            <span className="autor">Jarvis</span>
            <span className="texto-balao">{resposta.texto}</span>
            <button type="button" className="botao-icone" aria-label="Fechar resposta" onClick={() => setResposta(null)}>
              ×
            </button>
          </div>
        )}
        {avisoIa && (
          <div className="aviso-ia">
            <span>{avisoIa}</span>
            <button type="button" className="botao-icone" aria-label="Fechar aviso" onClick={() => setAvisoIa(null)}>
              ×
            </button>
          </div>
        )}
      </div>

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
        {aba === 'conversa' && <Conversa versao={versaoConversa} />}
        {aba === 'ajustes' && <Ajustes />}
      </main>
    </div>
  );
}
