// Boas-vindas da primeira abertura (Tarefa 11), em 3 passos: 1) microfone (permissão e escolha),
// 2) chave da OpenRouter, opcional (pular = modo local, sem IA), 3) teste de voz. Ao concluir, grava
// `boasVindasConcluidas` na config; apagar os dados do app faz elas voltarem.
import { useEffect, useRef, useState } from 'react';
import { atalhoLegivel } from '../../../shared/atalho';
import type { Ajustes, RespostaConfig } from '../../../shared/tipos';
import { AvisoPrivacidade, ChaveOpenRouter, EscolhaMicrofone, MensagemResultado, TesteVoz, useAcao } from '../painel/partesAjustes';
import { ouvirEvento } from '../ws';

type Alterar = (corpo: Partial<Ajustes>) => Promise<RespostaConfig>;

const TITULOS = ['Microfone', 'Inteligência artificial (opcional)', 'Teste de voz'];

export function BoasVindas({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  const [passo, setPasso] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const concluir = useAcao();

  // A cada troca de passo, o foco vai para o título (leitor de tela e teclado começam do topo).
  // Na abertura não: o foco programático mostraria o contorno de foco sem ninguém ter usado o teclado.
  const primeiraVez = useRef(true);
  useEffect(() => {
    if (primeiraVez.current) {
      primeiraVez.current = false;
      return;
    }
    titulo.current?.focus();
  }, [passo]);

  const ultimo = passo === TITULOS.length - 1;

  return (
    <div className="boas-vindas">
      <div className="caixa-boas-vindas" role="dialog" aria-modal="true" aria-labelledby="titulo-passo">
        <p className="secundario">
          Boas-vindas ao Jarvis · passo {passo + 1} de {TITULOS.length}
        </p>
        <ol className="trilha-passos" aria-hidden="true">
          {TITULOS.map((t, i) => (
            <li key={t} className={i === passo ? 'atual' : i < passo ? 'feito' : ''}>
              {t}
            </li>
          ))}
        </ol>
        <h2 id="titulo-passo" ref={titulo} tabIndex={-1}>
          {TITULOS[passo]}
        </h2>

        <div className="corpo-passo">
          {passo === 0 && <PassoMicrofone config={config} alterar={alterar} />}
          {passo === 1 && <PassoChave config={config} alterar={alterar} avancar={() => setPasso(2)} />}
          {passo === 2 && <PassoVoz config={config} />}
        </div>

        <MensagemResultado resultado={concluir.resultado} />
        <div className="acoes-passo">
          {passo > 0 && (
            <button type="button" className="botao" onClick={() => setPasso(passo - 1)}>
              Voltar
            </button>
          )}
          <span className="espaco" />
          {passo === 1 && (
            <button
              type="button"
              className="botao"
              onClick={() =>
                concluir.rodar(async () => {
                  await alterar({ usarIa: false });
                  setPasso(2);
                })
              }
            >
              Pular: usar sem IA
            </button>
          )}
          {ultimo ? (
            <button
              type="button"
              className="botao botao-acao"
              disabled={concluir.ocupado}
              onClick={() =>
                concluir.rodar(async () => {
                  await alterar({ boasVindasConcluidas: true });
                })
              }
            >
              Concluir
            </button>
          ) : (
            <button type="button" className="botao botao-acao" onClick={() => setPasso(passo + 1)}>
              Próximo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PassoMicrofone({ config, alterar }: { config: RespostaConfig; alterar: Alterar }) {
  const [ouvido, setOuvido] = useState<string | null>(null);
  useEffect(() => ouvirEvento('transcricao', (e) => setOuvido(e.texto)), []);
  return (
    <>
      <p>
        O Jarvis ouve pelo microfone e só presta atenção quando você diz <strong>"Jarvis"</strong>. O som é entendido
        aqui no computador: o áudio nunca sai dele, e o que foi ouvido sem o nome é descartado sem gravar.
      </p>
      <EscolhaMicrofone config={config} alterar={alterar} />
      <p className="dica">
        Para testar, diga: <strong>"Jarvis, que horas são?"</strong>
      </p>
      <p className="ouvido-teste" role="status">
        {ouvido ? (
          <>
            Ouvi: <strong>{ouvido}</strong>. O microfone está funcionando.
          </>
        ) : (
          'Ainda não ouvi o nome "Jarvis".'
        )}
      </p>
    </>
  );
}

function PassoChave({ config, alterar, avancar }: { config: RespostaConfig; alterar: Alterar; avancar: () => void }) {
  return (
    <>
      <p>
        Com uma chave grátis da OpenRouter, o Jarvis entende pedidos livres ("reorganiza meu dia, estou cansado"). Ela
        é opcional: sem ela, os comandos principais (criar, listar, concluir, adiar e lembrar tarefas) funcionam aqui
        no computador. Dá para colocar depois, em Ajustes.
      </p>
      <ChaveOpenRouter
        config={config}
        passoAPassoAberto={!config.temChave}
        aoSalvar={async (ok) => {
          if (!ok) return;
          await alterar({ usarIa: true });
          avancar();
        }}
      />
      <AvisoPrivacidade />
    </>
  );
}

function PassoVoz({ config }: { config: RespostaConfig }) {
  return (
    <>
      <p>Clique para ouvir o Jarvis. Velocidade, voz e como ele chama você ficam em Ajustes.</p>
      <TesteVoz rotulo="Ouvir o Jarvis" />
      <h3>Pronto para usar</h3>
      <ul className="dicas-uso">
        <li>
          Diga <strong>"Jarvis, me lembra de ligar para o banco amanhã às 10h"</strong>.
        </li>
        <li>
          Clique no anel para falar sem dizer o nome, ou use <strong>{atalhoLegivel(config.atalho)}</strong>.
        </li>
        <li>Clique duas vezes no anel para abrir este painel; o botão direito mostra o menu.</li>
        <li>Fechar o painel não encerra o Jarvis: ele fica no anel e no ícone da bandeja.</li>
      </ul>
    </>
  );
}
