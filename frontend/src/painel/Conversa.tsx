// Aba Conversa: histórico de pedidos e respostas, com "Limpar conversa".
import { useCallback, useEffect, useRef, useState } from 'react';
import { dataCurta } from '../../../shared/agenda';
import { dataLocal } from '../../../shared/datas';
import type { Mensagem } from '../../../shared/tipos';
import { chamarApi, textoDoErro } from '../api';
import { ouvirConexao, ouvirEvento } from '../ws';

const NOMES_FONTE = { ia: 'IA', local: 'sem IA', sistema: 'sistema' } as const;
const DICAS_FONTE = {
  ia: 'Respondido pela IA gratuita da OpenRouter.',
  local: 'Respondido sem IA, pelo interpretador local, aqui no computador.',
  sistema: 'Mensagem do próprio Jarvis.',
} as const;

/** "14:05" se for hoje; "ter 22/12 14:05" se não. */
function quando(em: string, hoje: string): string {
  const hora = em.slice(11, 16);
  const data = em.slice(0, 10);
  return data === hoje ? hora : `${dataCurta(data, hoje)} ${hora}`;
}

export function Conversa({ versao }: { versao: number }) {
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fim = useRef<HTMLLIElement>(null);

  const carregar = useCallback(() => {
    chamarApi<Mensagem[]>('/conversa')
      .then((lista) => {
        setMensagens(lista);
        setErro(null);
        setCarregou(true);
      })
      .catch((e: unknown) => setErro(textoDoErro(e)));
  }, []);

  // Carrega ao abrir, a cada pedido enviado (versao), a cada resposta e ao reconectar.
  useEffect(carregar, [carregar, versao]);
  useEffect(() => ouvirEvento('resposta', () => carregar()), [carregar]);
  useEffect(
    () =>
      ouvirConexao((ok) => {
        if (ok) carregar();
      }),
    [carregar],
  );

  // A conversa mais recente fica à vista. (Chaves: no Electron 45 scrollIntoView devolve uma Promise,
  // que o React tomaria como função de limpeza.)
  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' });
  }, [mensagens]);

  const limpar = () => {
    chamarApi<{ apagadas: number }>('/conversa', 'DELETE')
      .then(() => {
        setMensagens([]);
        setErro(null);
      })
      .catch((e: unknown) => setErro(`Não consegui limpar a conversa: ${textoDoErro(e)}`));
  };

  const hoje = dataLocal(new Date());

  return (
    <section className="conversa" aria-label="Conversa com o Jarvis">
      <div className="cabeca-conversa">
        <h2>Conversa</h2>
        <button type="button" className="botao" onClick={limpar} disabled={mensagens.length === 0}>
          Limpar conversa
        </button>
      </div>
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}
      {carregou && mensagens.length === 0 ? (
        <p className="vazio-aba">
          Nenhuma conversa ainda. Escreva um pedido no alto, por exemplo: “me lembra de beber água às 16h” ou “o que
          tenho hoje?”.
        </p>
      ) : (
        <ol className="mensagens">
          {mensagens.map((m, i) => (
            <li
              key={m.id}
              ref={i === mensagens.length - 1 ? fim : undefined}
              className={`mensagem ${m.autor === 'jarvis' ? 'mensagem-jarvis' : 'mensagem-usuario'}`}
            >
              <div className="cabeca-mensagem">
                <span className="autor">{m.autor === 'jarvis' ? 'Jarvis' : 'Você'}</span>
                <time dateTime={m.em}>{quando(m.em, hoje)}</time>
                {m.fonte && (
                  <span className="fonte" title={DICAS_FONTE[m.fonte]}>
                    {NOMES_FONTE[m.fonte]}
                  </span>
                )}
              </div>
              <p className="texto-mensagem">{m.texto}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
