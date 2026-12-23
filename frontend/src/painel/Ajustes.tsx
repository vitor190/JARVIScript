// Aba Ajustes (seção 6): voz e escuta (modo de escuta, microfone, voz ligada, velocidade, tratamento,
// saudação ao abrir), atalho e iniciar com o Windows, IA (chave com Testar e passo a passo, usar IA, modelo,
// pedidos usados hoje, aviso de privacidade) e limpar conversa. Cada mudança vai por PATCH /api/config e vale
// na hora: o backend avisa todas as janelas com o evento `config`, e o processo principal troca o atalho e a
// entrada de inicialização do Windows.
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { atalhoDoTeclado, atalhoLegivel, erroAtalho } from '../../../shared/atalho';
import type { Ajustes as TipoAjustes, ModoEscuta, RespostaConfig } from '../../../shared/tipos';
import { chamarApi } from '../api';
import { useConfig } from '../config';
import { AvisoPrivacidade, ChaveOpenRouter, EscolhaMicrofone, MensagemResultado, TesteVoz, useAcao } from './partesAjustes';

type Alterar = (corpo: Partial<TipoAjustes>) => Promise<RespostaConfig>;

const ATALHO_PADRAO = 'Ctrl+Shift+J';
const TRATAMENTOS = ['senhor', 'senhora', 'chefe', 'patrão', 'patroa'];

/** Hora local da próxima meia-noite UTC, quando a cota diária zera ("21:00" em Brasília). */
function horaQueZera(): string {
  const agora = new Date();
  const zera = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1));
  return zera.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function velocidadeLegivel(v: number): string {
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`;
}

export function Ajustes() {
  const { config, erro, alterar } = useConfig();

  if (!config) {
    return <p className="vazio-aba">{erro ? `Não consegui carregar os ajustes: ${erro}` : 'Carregando ajustes…'}</p>;
  }

  return (
    <div className="ajustes">
      <VozEEscuta config={config} alterar={alterar} />
      <AtalhoEWindows config={config} alterar={alterar} />
      <Ia config={config} alterar={alterar} />
      <ConversaEInicio alterar={alterar} />
    </div>
  );
}

/** Caixa de marcar que grava na hora. */
function Marcar({
  rotulo,
  valor,
  aoMudar,
  dica,
}: {
  rotulo: string;
  valor: boolean;
  aoMudar: (valor: boolean) => Promise<unknown>;
  dica?: string;
}) {
  const { ocupado, resultado, rodar } = useAcao();
  return (
    <>
      <label className="linha-ajuste">
        <input
          type="checkbox"
          checked={valor}
          disabled={ocupado}
          onChange={(e) => {
            const novo = e.target.checked;
            rodar(async () => {
              await aoMudar(novo);
            });
          }}
        />
        {rotulo}
      </label>
      {dica && <p className="dica recuo">{dica}</p>}
      <MensagemResultado resultado={resultado} />
    </>
  );
}

function VozEEscuta({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  const modo = useAcao();
  return (
    <section className="secao-ajustes" aria-labelledby="titulo-voz">
      <h2 id="titulo-voz">Voz e escuta</h2>

      <fieldset className="grupo-opcoes">
        <legend>Modo de escuta</legend>
        {(
          [
            ['sempre', 'Sempre atento', 'O microfone fica aberto e o Jarvis responde quando ouve "Jarvis". Nada é gravado.'],
            ['atalho', 'Só pelo atalho', 'O microfone só abre quando você clica no anel ou usa o atalho.'],
          ] as [ModoEscuta, string, string][]
        ).map(([valor, nome, dica]) => (
          <label key={valor} className="opcao">
            <input
              type="radio"
              name="modo-escuta"
              value={valor}
              checked={config.modoEscuta === valor}
              disabled={modo.ocupado}
              onChange={() =>
                modo.rodar(async () => {
                  await alterar({ modoEscuta: valor });
                })
              }
            />
            <span>
              {nome}
              <span className="dica bloco">{dica}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <MensagemResultado resultado={modo.resultado} />

      <EscolhaMicrofone config={config} alterar={alterar} />

      <Marcar
        rotulo="Voz ligada"
        valor={config.vozLigada}
        aoMudar={(v) => alterar({ vozLigada: v })}
        dica="Desligada, o Jarvis responde só por escrito (no balão do anel e no painel)."
      />
      <Velocidade config={config} alterar={alterar} />
      <Tratamento config={config} alterar={alterar} />
      <Marcar
        rotulo="Saudação ao abrir"
        valor={config.saudacao}
        aoMudar={(v) => alterar({ saudacao: v })}
        dica={`"Bom dia, ${config.tratamento}. Estou à disposição." quando o Jarvis abre.`}
      />
    </section>
  );
}

/** Velocidade da fala: o controle desliza à vontade e grava 400 ms depois de parar. */
function Velocidade({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  const [valor, setValor] = useState(config.velocidade);
  const { resultado, rodar } = useAcao();
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setValor(config.velocidade), [config.velocidade]);
  useEffect(() => () => clearTimeout(espera.current ?? undefined), []);

  const mudar = (novo: number) => {
    setValor(novo);
    clearTimeout(espera.current ?? undefined);
    espera.current = setTimeout(() => {
      rodar(async () => {
        await alterar({ velocidade: novo });
      });
    }, 400);
  };

  return (
    <>
      <div className="campo-ajuste">
        <label htmlFor="velocidade">Velocidade da fala</label>
        <div className="linha-form">
          <input
            id="velocidade"
            className="deslizante"
            type="range"
            min={0.5}
            max={2}
            step={0.05}
            value={valor}
            aria-valuetext={velocidadeLegivel(valor)}
            onChange={(e) => mudar(Number(e.target.value))}
          />
          <span className="numero" aria-hidden="true">
            {velocidadeLegivel(valor)}
          </span>
          <button type="button" className="botao" disabled={valor === 1} onClick={() => mudar(1)}>
            Normal
          </button>
          <TesteVoz />
        </div>
      </div>
      <MensagemResultado resultado={resultado} />
    </>
  );
}

function Tratamento({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  const [valor, setValor] = useState(config.tratamento);
  const { ocupado, resultado, rodar } = useAcao();
  useEffect(() => setValor(config.tratamento), [config.tratamento]);
  const salvar = (e: FormEvent) => {
    e.preventDefault();
    rodar(async () => {
      const c = await alterar({ tratamento: valor.trim() });
      return `Pronto: o Jarvis vai chamar você de "${c.tratamento}".`;
    });
  };
  return (
    <>
      <form className="campo-ajuste" onSubmit={salvar}>
        <label htmlFor="tratamento">Como o Jarvis chama você</label>
        <div className="linha-form">
          <input
            id="tratamento"
            type="text"
            list="tratamentos"
            maxLength={40}
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
          <datalist id="tratamentos">
            {TRATAMENTOS.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <button type="submit" className="botao" disabled={ocupado || !valor.trim() || valor.trim() === config.tratamento}>
            Salvar
          </button>
        </div>
        <p className="dica">Ex.: "Sim, {valor.trim() || config.tratamento}?"</p>
      </form>
      <MensagemResultado resultado={resultado} />
    </>
  );
}

function AtalhoEWindows({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  return (
    <section className="secao-ajustes" aria-labelledby="titulo-atalho">
      <h2 id="titulo-atalho">Atalho e Windows</h2>
      <CampoAtalho config={config} alterar={alterar} />
      <Marcar
        rotulo="Iniciar com o Windows"
        valor={config.iniciarComWindows}
        aoMudar={(v) => alterar({ iniciarComWindows: v })}
        dica="Ao entrar no Windows, o Jarvis abre sozinho, só com o anel e o ícone da bandeja (sem o painel)."
      />
    </section>
  );
}

/** Grava o atalho apertando a combinação no campo. Esc desiste; Tab sai do campo. */
function CampoAtalho({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  const [novo, setNovo] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);
  const { ocupado, resultado, rodar } = useAcao();

  const tecla = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!gravando) return;
    if (e.key === 'Tab') return;
    e.preventDefault();
    if (e.key === 'Escape') {
      setGravando(false);
      setNovo(null);
      setProblema(null);
      return;
    }
    const combinacao = atalhoDoTeclado(e);
    if (!combinacao) return; // só modificadores por enquanto
    const erro = erroAtalho(combinacao);
    setProblema(erro);
    if (!erro) {
      setNovo(combinacao);
      setGravando(false);
    }
  };

  const salvar = (atalho: string) =>
    rodar(async () => {
      await alterar({ atalho });
      setNovo(null);
      return `Atalho trocado para ${atalhoLegivel(atalho)}.`;
    });

  const mostrado = gravando ? 'Aperte a combinação…' : atalhoLegivel(novo ?? config.atalho);

  return (
    <div className="campo-ajuste">
      <span id="rotulo-atalho">Atalho para falar</span>
      <div className="linha-form">
        <button
          type="button"
          className={`campo-atalho ${gravando ? 'gravando' : ''}`}
          aria-labelledby="rotulo-atalho"
          aria-describedby="dica-atalho"
          onClick={() => {
            setGravando(true);
            setProblema(null);
          }}
          onBlur={() => setGravando(false)}
          onKeyDown={tecla}
        >
          {mostrado}
        </button>
        {novo && novo !== config.atalho && (
          <>
            <button type="button" className="botao botao-acao" disabled={ocupado} onClick={() => salvar(novo)}>
              Salvar atalho
            </button>
            <button type="button" className="botao" onClick={() => setNovo(null)}>
              Cancelar
            </button>
          </>
        )}
        {!novo && config.atalho !== ATALHO_PADRAO && (
          <button type="button" className="botao" disabled={ocupado} onClick={() => salvar(ATALHO_PADRAO)}>
            Voltar para {atalhoLegivel(ATALHO_PADRAO)}
          </button>
        )}
      </div>
      <p className="dica" id="dica-atalho">
        Funciona em qualquer programa e faz o mesmo que clicar no anel. Para trocar, clique no campo e aperte a nova
        combinação (com Ctrl, Alt ou a tecla Windows); Esc desiste.
      </p>
      {problema && (
        <p className="erro" role="alert">
          {problema}
        </p>
      )}
      {config.avisoAtalho && (
        <p className="erro" role="alert">
          {config.avisoAtalho}
        </p>
      )}
      {/* "Atalho trocado" não aparece junto do aviso de que o Windows recusou o atalho. */}
      <MensagemResultado resultado={config.avisoAtalho && resultado?.ok ? null : resultado} />
    </div>
  );
}

function Ia({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  const [modelo, setModelo] = useState(config.modelo);
  const acaoModelo = useAcao();
  // O campo do modelo começa com o valor salvo (e acompanha mudanças vindas de fora).
  useEffect(() => setModelo(config.modelo), [config.modelo]);

  const salvarModelo = (e: FormEvent) => {
    e.preventDefault();
    acaoModelo.rodar(async () => {
      await alterar({ modelo: modelo.trim() });
      return 'Modelo salvo.';
    });
  };

  return (
    <section className="secao-ajustes" aria-labelledby="titulo-ia">
      <h2 id="titulo-ia">Inteligência artificial</h2>
      <p className="dica">
        Com a IA gratuita da OpenRouter, o Jarvis entende pedidos livres ("reorganiza meu dia"). Sem ela, os comandos
        principais continuam funcionando aqui no computador.
      </p>

      <Marcar rotulo="Usar IA" valor={config.usarIa} aoMudar={(v) => alterar({ usarIa: v })} />

      <h3>Privacidade</h3>
      <AvisoPrivacidade />

      <h3>Chave da OpenRouter</h3>
      <ChaveOpenRouter config={config} />

      <h3>Modelo</h3>
      <form className="linha-form" onSubmit={salvarModelo}>
        <input
          type="text"
          spellCheck={false}
          aria-label="Modelo da OpenRouter"
          aria-describedby="dica-modelo"
          value={modelo}
          onChange={(e) => setModelo(e.target.value)}
        />
        <button type="submit" className="botao" disabled={acaoModelo.ocupado || modelo.trim() === config.modelo}>
          Salvar modelo
        </button>
      </form>
      <p className="dica" id="dica-modelo">
        Só modelos grátis: "openrouter/free" (escolhe sozinho um modelo grátis disponível) ou um nome terminado em ":free".
      </p>
      <MensagemResultado resultado={acaoModelo.resultado} />

      <h3>Pedidos usados hoje</h3>
      <p>
        <strong>{config.usoIa.hoje}</strong> de {config.usoIa.limite}
        <span className="secundario"> · zera às {horaQueZera()} (meia-noite UTC). Cada comando gasta um pedido.</span>
      </p>
    </section>
  );
}

function ConversaEInicio({ alterar }: { alterar: Alterar }) {
  const [confirmar, setConfirmar] = useState(false);
  const limpar = useAcao();
  const rever = useAcao();
  return (
    <section className="secao-ajustes" aria-labelledby="titulo-conversa">
      <h2 id="titulo-conversa">Conversa</h2>
      <p className="dica">Apaga o histórico de pedidos e respostas (aba Conversa). As tarefas não são tocadas.</p>
      <div className="linha-form">
        {confirmar ? (
          <>
            <span>Apagar toda a conversa?</span>
            <button
              type="button"
              className="botao botao-perigo"
              disabled={limpar.ocupado}
              onClick={() =>
                limpar.rodar(async () => {
                  const r = await chamarApi<{ apagadas: number }>('/conversa', 'DELETE');
                  setConfirmar(false);
                  if (r.apagadas === 0) return 'A conversa já estava vazia.';
                  return r.apagadas === 1 ? 'Conversa apagada (1 mensagem).' : `Conversa apagada (${r.apagadas} mensagens).`;
                })
              }
            >
              Apagar
            </button>
            <button type="button" className="botao" onClick={() => setConfirmar(false)}>
              Cancelar
            </button>
          </>
        ) : (
          <button type="button" className="botao" onClick={() => setConfirmar(true)}>
            Limpar conversa
          </button>
        )}
      </div>
      <MensagemResultado resultado={limpar.resultado} />

      <h3>Boas-vindas</h3>
      <p className="dica">Mostra de novo os 3 passos da primeira abertura (microfone, chave, teste de voz).</p>
      <button
        type="button"
        className="botao"
        disabled={rever.ocupado}
        onClick={() =>
          rever.rodar(async () => {
            await alterar({ boasVindasConcluidas: false });
          })
        }
      >
        Rever as boas-vindas
      </button>
      <MensagemResultado resultado={rever.resultado} />
    </section>
  );
}
