// Uma tarefa numa lista: hora, título (abre a edição), concluir/reabrir e excluir.
import type { KeyboardEvent } from 'react';
import type { Tarefa } from '../../../../shared/tipos';
import { NOMES_REPETICAO } from '../../../../shared/agenda';

export interface AcoesTarefa {
  editar(t: Tarefa): void;
  alternar(t: Tarefa): void;
  excluir(t: Tarefa): void;
}

interface Props {
  tarefa: Tarefa;
  /** Texto da coluna de tempo: "15:30", "sem hora", "ter 22/12 09:00"… */
  quando: string;
  atrasada: boolean;
  acoes: AcoesTarefa;
}

export function LinhaTarefa({ tarefa: t, quando, atrasada, acoes }: Props) {
  const concluida = t.status === 'concluida';
  const classes = ['linha', atrasada ? 'atrasada' : '', concluida ? 'concluida' : ''].join(' ');
  const detalhes = [
    atrasada ? 'atrasada' : '',
    concluida ? 'concluída' : '',
    t.prioridade === 'alta' ? 'prioridade alta' : '',
    t.repeticao !== 'nenhuma' ? NOMES_REPETICAO[t.repeticao].toLowerCase() : '',
  ].filter(Boolean);

  // Delete no título também exclui.
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Delete') {
      e.preventDefault();
      acoes.excluir(t);
    }
  };

  return (
    <li className={classes}>
      <span className="quando">{quando}</span>
      <button
        type="button"
        className="titulo-tarefa"
        onClick={() => acoes.editar(t)}
        onKeyDown={tecla}
        aria-label={`${t.titulo}, ${quando}${detalhes.length ? `, ${detalhes.join(', ')}` : ''}. Enter edita, Delete exclui.`}
        title={t.descricao ? `${t.titulo}\n\n${t.descricao}` : t.titulo}
      >
        {t.prioridade === 'alta' && <span className="marca-prioridade" aria-hidden="true">!</span>}
        <span className="texto-titulo">{t.titulo}</span>
        {t.repeticao !== 'nenhuma' && (
          <span className="marca-repete" aria-hidden="true" title={NOMES_REPETICAO[t.repeticao]}>
            ↻
          </span>
        )}
      </button>
      <button
        type="button"
        className="marcar"
        aria-pressed={concluida}
        aria-label={concluida ? `Reabrir ${t.titulo}` : `Concluir ${t.titulo}`}
        title={concluida ? 'Reabrir' : 'Concluir'}
        onClick={() => acoes.alternar(t)}
      >
        <span aria-hidden="true">{concluida ? '●' : '○'}</span>
      </button>
      <button
        type="button"
        className="botao-icone excluir"
        aria-label={`Excluir ${t.titulo}`}
        title="Excluir"
        onClick={() => acoes.excluir(t)}
      >
        ×
      </button>
    </li>
  );
}
