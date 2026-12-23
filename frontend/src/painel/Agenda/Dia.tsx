// Coluna do dia selecionado: tarefas com hora, sem hora e "+ Nova tarefa".
import { forwardRef } from 'react';
import type { Tarefa } from '../../../../shared/tipos';
import { LinhaTarefa } from './LinhaTarefa';
import type { AcoesTarefa } from './LinhaTarefa';
import { compararNoDia, dataPorExtenso, estaAtrasada, tituloDoDia } from '../../../../shared/agenda';

interface Props {
  data: string;
  hoje: string;
  agora: string;
  tarefas: Tarefa[];
  carregou: boolean;
  acoes: AcoesTarefa;
  aoNova(): void;
}

export const Dia = forwardRef<HTMLElement, Props>(function Dia(
  { data, hoje, agora, tarefas, carregou, acoes, aoNova },
  ref,
) {
  const ordenadas = [...tarefas].sort(compararNoDia);
  return (
    <section className="dia" ref={ref} tabIndex={-1} aria-label={`Tarefas de ${dataPorExtenso(data)}`}>
      <h2 className="titulo-dia">
        {tituloDoDia(data)}
        {data === hoje && <span className="secundario"> · hoje</span>}
      </h2>
      {carregou && ordenadas.length === 0 && (
        <p className="vazio">Nada marcado. Diga: Jarvis, me lembra de… ou use + Nova tarefa.</p>
      )}
      <ul className="lista-dia">
        {ordenadas.map((t) => (
          <LinhaTarefa
            key={t.id}
            tarefa={t}
            quando={t.hora ?? 'sem hora'}
            atrasada={estaAtrasada(t, agora)}
            acoes={acoes}
          />
        ))}
      </ul>
      <button type="button" className="nova-tarefa" onClick={aoNova}>
        + Nova tarefa
      </button>
    </section>
  );
});
