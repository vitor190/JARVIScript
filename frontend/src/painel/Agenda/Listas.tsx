// Listas Atrasadas · Sem data, abaixo da coluna do dia.
import { useState } from 'react';
import type { Tarefa } from '../../../../shared/tipos';
import { LinhaTarefa } from './LinhaTarefa';
import type { AcoesTarefa } from './LinhaTarefa';
import { compararCronologico, dataCurta, estaAtrasada } from '../../../../shared/agenda';

type QualLista = 'atrasadas' | 'semData';

interface Props {
  tarefas: Tarefa[];
  hoje: string;
  agora: string;
  acoes: AcoesTarefa;
}

export function Listas({ tarefas, hoje, agora, acoes }: Props) {
  const [qual, setQual] = useState<QualLista>('atrasadas');
  const atrasadas = tarefas.filter((t) => estaAtrasada(t, agora)).sort(compararCronologico);
  const semData = tarefas.filter((t) => t.data === null && t.status === 'pendente').sort((a, b) => a.id - b.id);
  const lista = qual === 'atrasadas' ? atrasadas : semData;

  return (
    <section className="listas" aria-label="Atrasadas e sem data">
      <div className="seletor-listas">
        <button
          type="button"
          aria-pressed={qual === 'atrasadas'}
          className={atrasadas.length > 0 ? 'tem-atraso' : ''}
          onClick={() => setQual('atrasadas')}
        >
          Atrasadas <span className="contagem">{atrasadas.length}</span>
        </button>
        <span aria-hidden="true" className="secundario">
          ·
        </span>
        <button type="button" aria-pressed={qual === 'semData'} onClick={() => setQual('semData')}>
          Sem data <span className="contagem">{semData.length}</span>
        </button>
      </div>
      {lista.length === 0 ? (
        <p className="vazio">
          {qual === 'atrasadas'
            ? 'Nada atrasado.'
            : 'Nenhuma tarefa sem data. Crie uma e deixe o dia em branco para ela ficar aqui.'}
        </p>
      ) : (
        <ul className="lista-extra">
          {lista.map((t) => (
            <LinhaTarefa
              key={t.id}
              tarefa={t}
              quando={t.data ? `${dataCurta(t.data, hoje)}${t.hora ? ` ${t.hora}` : ''}` : 'sem data'}
              atrasada={qual === 'atrasadas'}
              acoes={acoes}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
