// Partes usadas pela aba Ajustes e pelas boas-vindas: chave da OpenRouter (com Testar e passo a passo),
// aviso de privacidade da IA, escolha do microfone (com a situação dele) e teste de voz.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Ajustes, RespostaConfig, ResultadoTesteChave } from '../../../shared/tipos';
import { MOTIVO_SILENCIADO, ouvirMic, tentarDeNovo } from '../audio/captura';
import type { SituacaoMic } from '../audio/captura';
import { chamarApi, textoDoErro } from '../api';

export type Resultado = { ok: boolean; texto: string } | null;

/** Resultado de uma ação (sucesso discreto, erro em destaque). */
export function MensagemResultado({ resultado }: { resultado: Resultado }) {
  if (!resultado) return null;
  return (
    <p className={resultado.ok ? 'ok' : 'erro'} role={resultado.ok ? 'status' : 'alert'}>
      {resultado.texto}
    </p>
  );
}

/** Uma ação por vez, com o resultado guardado para mostrar. */
export function useAcao() {
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<Resultado>(null);
  const rodar = (fn: () => Promise<string | Resultado | void>) => {
    if (ocupado) return;
    setOcupado(true);
    setResultado(null);
    fn()
      .then((r) => {
        if (typeof r === 'string') setResultado({ ok: true, texto: r });
        else if (r) setResultado(r);
      })
      .catch((e: unknown) => setResultado({ ok: false, texto: textoDoErro(e) }))
      .finally(() => setOcupado(false));
  };
  return { ocupado, resultado, setResultado, rodar };
}

export function PassoAPassoChave({ aberto = false }: { aberto?: boolean }) {
  return (
    <details className="passo-a-passo" open={aberto}>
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
  );
}

export function AvisoPrivacidade() {
  return (
    <p className="dica aviso-privacidade">
      Só o texto dos pedidos e a lista de tarefas vão para a OpenRouter; o áudio nunca sai do computador. Parte dos
      provedores grátis pode usar esses textos para treinar modelos. Se não quiser isso, desligue "Usar IA" em Ajustes: os
      comandos principais continuam funcionando aqui no computador.
    </p>
  );
}

/**
 * Chave da OpenRouter: situação, campo com "Salvar e testar", "Testar", "Apagar chave" e passo a passo.
 * A chave vai ao processo principal (cifrada com safeStorage) e nunca volta para a tela.
 */
export function ChaveOpenRouter({
  config,
  aoSalvar,
  passoAPassoAberto = false,
}: {
  config: RespostaConfig;
  /** Depois de guardar e testar (ex.: as boas-vindas ligam a IA). */
  aoSalvar?: (ok: boolean) => Promise<void> | void;
  passoAPassoAberto?: boolean;
}) {
  const [chave, setChave] = useState('');
  const { ocupado, resultado, rodar } = useAcao();

  const testar = async (): Promise<Resultado> => {
    const r = await chamarApi<ResultadoTesteChave>('/config/testar-chave', 'POST');
    return { ok: r.ok, texto: r.mensagem };
  };

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    if (!chave.trim()) return;
    rodar(async () => {
      const r = await window.jarvis.salvarChave(chave);
      if (!r.ok) return { ok: false, texto: r.mensagem ?? 'Não consegui guardar a chave.' };
      setChave('');
      // O backend recebe a chave por mensagem do processo principal: espera um instante antes de testar.
      await new Promise((fim) => setTimeout(fim, 300));
      const teste = await testar();
      await aoSalvar?.(teste?.ok ?? false);
      return teste;
    });
  };

  return (
    <>
      <p className={config.temChave ? '' : 'secundario'} role="status">
        {config.temChave
          ? 'Chave guardada neste computador, criptografada pelo Windows.'
          : 'Nenhuma chave guardada: o Jarvis responde sem IA, só com os comandos principais.'}
      </p>
      <form className="linha-form" onSubmit={salvar}>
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
            <button type="button" className="botao" disabled={ocupado} onClick={() => rodar(testar)}>
              Testar
            </button>
            <button
              type="button"
              className="botao botao-perigo"
              disabled={ocupado}
              onClick={() =>
                rodar(async () => {
                  await window.jarvis.apagarChave();
                  return 'Chave apagada deste computador.';
                })
              }
            >
              Apagar chave
            </button>
          </>
        )}
      </form>
      <MensagemResultado resultado={resultado} />
      <PassoAPassoChave aberto={passoAPassoAberto} />
    </>
  );
}

/** Ids que o Chromium cria no Windows e que repetem um microfone real. */
const IDS_VIRTUAIS = new Set(['default', 'communications']);

/** Microfones do computador (com nome, porque a tela do app tem a permissão de microfone). */
function useMicrofones(): MediaDeviceInfo[] {
  const [lista, setLista] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    let vivo = true;
    const atualizar = () => {
      navigator.mediaDevices
        ?.enumerateDevices()
        .then((todos) => {
          if (vivo) setLista(todos.filter((d) => d.kind === 'audioinput' && !IDS_VIRTUAIS.has(d.deviceId)));
        })
        .catch(() => undefined);
    };
    atualizar();
    navigator.mediaDevices?.addEventListener('devicechange', atualizar);
    return () => {
      vivo = false;
      navigator.mediaDevices?.removeEventListener('devicechange', atualizar);
    };
  }, []);
  return lista;
}

/** Situação do microfone (espelhada do anel, que é quem ouve) em texto. */
export function textoMic(mic: SituacaoMic): string {
  if (mic.tipo === 'ligado') return 'Microfone ligado: o Jarvis está ouvindo, à espera do nome "Jarvis".';
  if (mic.tipo === 'abrindo') return 'Abrindo o microfone…';
  if (mic.tipo === 'erro') return mic.texto;
  if (mic.motivo === MOTIVO_SILENCIADO) {
    return 'Microfone silenciado. Para o Jarvis ouvir de novo, desmarque "Silenciar o microfone" no ícone da bandeja.';
  }
  return mic.motivo ? `Microfone fechado: ${mic.motivo}.` : 'Microfone fechado.';
}

/** Escolha do microfone, com a situação dele e "Tentar de novo" se deu erro. */
export function EscolhaMicrofone({
  config,
  alterar,
}: {
  config: RespostaConfig;
  alterar: (corpo: Partial<Ajustes>) => Promise<RespostaConfig>;
}) {
  const microfones = useMicrofones();
  const [mic, setMic] = useState<SituacaoMic>({ tipo: 'desligado', motivo: '' });
  const { ocupado, resultado, rodar } = useAcao();
  useEffect(() => ouvirMic(setMic), []);

  const escolhido = config.microfone ?? '';
  const sumiu = escolhido !== '' && microfones.length > 0 && !microfones.some((m) => m.deviceId === escolhido);

  return (
    <>
      <label className="campo-ajuste">
        <span>Microfone</span>
        <select
          value={escolhido}
          disabled={ocupado}
          onChange={(e) => {
            const valor = e.target.value || null;
            rodar(async () => {
              await alterar({ microfone: valor });
            });
          }}
        >
          <option value="">Padrão do Windows</option>
          {microfones.map((m, i) => (
            <option key={m.deviceId} value={m.deviceId}>
              {m.label || `Microfone ${i + 1}`}
            </option>
          ))}
          {sumiu && <option value={escolhido}>Microfone escolhido (desconectado)</option>}
        </select>
      </label>
      {sumiu && <p className="dica">O microfone escolhido não está conectado: enquanto isso, o Jarvis usa o padrão do Windows.</p>}
      <div className={mic.tipo === 'erro' ? 'aviso-ia aviso-mic' : 'situacao-mic'} role={mic.tipo === 'erro' ? 'alert' : 'status'}>
        <span>{textoMic(mic)}</span>
        {mic.tipo === 'erro' && (
          <button type="button" className="botao" onClick={tentarDeNovo}>
            Tentar de novo
          </button>
        )}
      </div>
      <MensagemResultado resultado={resultado?.ok ? null : resultado} />
    </>
  );
}

/** "Ouvir a voz": o Jarvis fala uma frase de teste, na velocidade e com o tratamento dos ajustes. */
export function TesteVoz({ rotulo = 'Ouvir a voz' }: { rotulo?: string }) {
  const { ocupado, resultado, rodar } = useAcao();
  return (
    <>
      <button
        type="button"
        className="botao botao-acao"
        disabled={ocupado}
        onClick={() =>
          rodar(async () => {
            const r = await chamarApi<ResultadoTesteChave>('/voz/testar', 'POST');
            return { ok: r.ok, texto: r.mensagem };
          })
        }
      >
        {rotulo}
      </button>
      <MensagemResultado resultado={resultado} />
    </>
  );
}
