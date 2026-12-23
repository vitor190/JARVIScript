// Aba Ajustes (seção 6). Nesta fase, só a parte de IA: chave da OpenRouter com Testar e passo a passo,
// usar IA, modelo, pedidos usados hoje e aviso de privacidade.
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { RespostaConfig, ResultadoTesteChave } from '../../../shared/tipos';
import { chamarApi, textoDoErro } from '../api';
import { ouvirConexao, ouvirEvento } from '../ws';

type Resultado = { ok: boolean; texto: string } | null;

/** Hora local da próxima meia-noite UTC, quando a cota diária zera ("21:00" em Brasília). */
function horaQueZera(): string {
  const agora = new Date();
  const zera = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1));
  return zera.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function Ajustes() {
  const [config, setConfig] = useState<RespostaConfig | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [chave, setChave] = useState('');
  const [modelo, setModelo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [resultadoChave, setResultadoChave] = useState<Resultado>(null);
  const [resultadoModelo, setResultadoModelo] = useState<Resultado>(null);

  const carregar = useCallback(() => {
    chamarApi<RespostaConfig>('/config')
      .then((c) => {
        setConfig(c);
        setErro(null);
      })
      .catch((e: unknown) => setErro(textoDoErro(e)));
  }, []);

  useEffect(carregar, [carregar]);
  useEffect(() => ouvirEvento('config', carregar), [carregar]);
  useEffect(
    () =>
      ouvirConexao((conectado) => {
        if (conectado) carregar();
      }),
    [carregar],
  );
  // O campo do modelo começa com o valor salvo (e acompanha mudanças vindas de fora).
  useEffect(() => {
    if (config) setModelo(config.modelo);
  }, [config?.modelo]);

  const alterar = async (corpo: Partial<RespostaConfig>) => {
    const c = await chamarApi<RespostaConfig>('/config', 'PATCH', corpo);
    setConfig(c);
  };

  const testar = async () => {
    const r = await chamarApi<ResultadoTesteChave>('/config/testar-chave', 'POST');
    setResultadoChave({ ok: r.ok, texto: r.mensagem });
  };

  const salvarChave = (e: FormEvent) => {
    e.preventDefault();
    if (!chave.trim() || ocupado) return;
    setOcupado(true);
    setResultadoChave(null);
    window.jarvis
      .salvarChave(chave)
      .then(async (r) => {
        if (!r.ok) {
          setResultadoChave({ ok: false, texto: r.mensagem ?? 'Não consegui guardar a chave.' });
          return;
        }
        setChave('');
        // O backend recebe a chave por mensagem do processo principal: espera um instante antes de testar.
        await new Promise((fim) => setTimeout(fim, 300));
        await testar();
      })
      .catch((e: unknown) => setResultadoChave({ ok: false, texto: textoDoErro(e) }))
      .finally(() => setOcupado(false));
  };

  const acao = (fn: () => Promise<void>, onde: (r: Resultado) => void) => {
    if (ocupado) return;
    setOcupado(true);
    onde(null);
    fn()
      .catch((e: unknown) => onde({ ok: false, texto: textoDoErro(e) }))
      .finally(() => setOcupado(false));
  };

  const salvarModelo = (e: FormEvent) => {
    e.preventDefault();
    acao(async () => {
      await alterar({ modelo: modelo.trim() });
      setResultadoModelo({ ok: true, texto: 'Modelo salvo.' });
    }, setResultadoModelo);
  };

  if (!config) {
    return <p className="vazio-aba">{erro ? `Não consegui carregar os ajustes: ${erro}` : 'Carregando ajustes…'}</p>;
  }

  return (
    <div className="ajustes">
      <section className="secao-ajustes" aria-labelledby="titulo-ia">
        <h2 id="titulo-ia">Inteligência artificial</h2>
        <p className="dica">
          Com a IA gratuita da OpenRouter, o Jarvis entende pedidos livres ("reorganiza meu dia"). Sem ela, os comandos
          principais continuam funcionando aqui no computador.
        </p>

        <label className="linha-ajuste">
          <input
            type="checkbox"
            checked={config.usarIa}
            disabled={ocupado}
            onChange={(e) => {
              const valor = e.target.checked;
              acao(() => alterar({ usarIa: valor }), setResultadoModelo);
            }}
          />
          Usar IA
        </label>

        <h3>Chave da OpenRouter</h3>
        <p className={config.temChave ? '' : 'secundario'} role="status">
          {config.temChave
            ? 'Chave guardada neste computador, criptografada pelo Windows.'
            : 'Nenhuma chave guardada: por enquanto o Jarvis responde sem IA.'}
        </p>
        <form className="linha-form" onSubmit={salvarChave}>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={config.temChave ? 'Colar outra chave…' : 'Cole aqui a chave (sk-or-v1-…)'}
            aria-label="Chave da OpenRouter"
            value={chave}
            onChange={(e) => setChave(e.target.value)}
          />
          <button type="submit" className="botao botao-acao" disabled={ocupado || !chave.trim()}>
            Salvar e testar
          </button>
          {config.temChave && (
            <>
              <button type="button" className="botao" disabled={ocupado} onClick={() => acao(testar, setResultadoChave)}>
                Testar
              </button>
              <button
                type="button"
                className="botao botao-perigo"
                disabled={ocupado}
                onClick={() =>
                  acao(async () => {
                    await window.jarvis.apagarChave();
                    setResultadoChave({ ok: true, texto: 'Chave apagada deste computador.' });
                  }, setResultadoChave)
                }
              >
                Apagar chave
              </button>
            </>
          )}
        </form>
        {resultadoChave && (
          <p className={resultadoChave.ok ? 'ok' : 'erro'} role="alert">
            {resultadoChave.texto}
          </p>
        )}

        <details className="passo-a-passo">
          <summary>Como conseguir a chave grátis (sem cartão)</summary>
          <ol>
            <li>
              No navegador, abra <strong>openrouter.ai/keys</strong>.
            </li>
            <li>Entre com Google, GitHub ou e-mail. Não cadastre cartão nem compre créditos: o plano grátis basta.</li>
            <li>Clique em "Create API Key", dê um nome (por exemplo, Jarvis) e confirme.</li>
            <li>Copie a chave, que começa com "sk-or-v1-" e só aparece uma vez, e cole no campo acima.</li>
          </ol>
        </details>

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
          <button type="submit" className="botao" disabled={ocupado || modelo.trim() === config.modelo}>
            Salvar modelo
          </button>
        </form>
        <p className="dica" id="dica-modelo">
          Só modelos grátis: "openrouter/free" (escolhe sozinho um modelo grátis disponível) ou um nome terminado em
          ":free".
        </p>
        {resultadoModelo && (
          <p className={resultadoModelo.ok ? 'ok' : 'erro'} role="alert">
            {resultadoModelo.texto}
          </p>
        )}

        <h3>Pedidos usados hoje</h3>
        <p>
          <strong>{config.usoIa.hoje}</strong> de {config.usoIa.limite}
          <span className="secundario"> · zera às {horaQueZera()} (meia-noite UTC). Cada comando gasta um pedido.</span>
        </p>

        <h3>Privacidade</h3>
        <p className="dica aviso-privacidade">
          Só o texto dos pedidos e a lista de tarefas vão para a OpenRouter; o áudio nunca sai do computador. Parte dos
          provedores grátis pode usar esses textos para treinar modelos. Se não quiser isso, desligue "Usar IA".
        </p>
      </section>
    </div>
  );
}
