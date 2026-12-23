// Calendário do mês, semana começando na segunda. Setas movem o dia, Enter abre o dia.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { somarDias, somarMeses } from '../../../../shared/datas';
import type { Tarefa } from '../../../../shared/tipos';
import {
  DIAS_SEMANA,
  compararNoDia,
  dataPorExtenso,
  diasDaGrade,
  estaAtrasada,
  inicioDaSemana,
  nomeDoMes,
} from '../../../../shared/agenda';

interface Props {
  tarefas: Tarefa[];
  selecionado: string;
  hoje: string;
  agora: string;
  aoSelecionar(data: string): void;
  aoAbrirDia(): void;
}

const ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];
const ALTURA_LINHA_PX = 17;
const ALTURA_CABECA_CELULA_PX = 24;

export function Calendario({ tarefas, selecionado, hoje, agora, aoSelecionar, aoAbrirDia }: Props) {
  const dias = useMemo(() => diasDaGrade(selecionado), [selecionado]);
  const mesAtual = selecionado.slice(0, 7);
  const grade = useRef<HTMLDivElement>(null);
  const focarSelecionado = useRef(false);
  const [maxLinhas, setMaxLinhas] = useState(3);

  // Quantos títulos cabem em cada célula, conforme o tamanho da janela.
  useLayoutEffect(() => {
    const el = grade.current;
    if (!el) return;
    const medir = () => {
      const celula = el.querySelector<HTMLElement>('.celula');
      if (!celula) return;
      const livre = celula.clientHeight - ALTURA_CABECA_CELULA_PX;
      setMaxLinhas(Math.max(0, Math.floor(livre / ALTURA_LINHA_PX)));
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    if (!focarSelecionado.current) return;
    focarSelecionado.current = false;
    grade.current?.querySelector<HTMLElement>(`[data-data="${selecionado}"]`)?.focus();
  }, [selecionado]);

  const porDia = useMemo(() => {
    const mapa = new Map<string, Tarefa[]>();
    for (const t of tarefas) {
      if (!t.data) continue;
      const lista = mapa.get(t.data);
      if (lista) lista.push(t);
      else mapa.set(t.data, [t]);
    }
    for (const lista of mapa.values()) lista.sort(compararNoDia);
    return mapa;
  }, [tarefas]);

  const ir = (data: string, focar = true) => {
    focarSelecionado.current = focar;
    aoSelecionar(data);
  };

  const tecla = (e: KeyboardEvent) => {
    const mapa: Record<string, () => string> = {
      ArrowLeft: () => somarDias(selecionado, -1),
      ArrowRight: () => somarDias(selecionado, 1),
      ArrowUp: () => somarDias(selecionado, -7),
      ArrowDown: () => somarDias(selecionado, 7),
      PageUp: () => somarMeses(selecionado, -1),
      PageDown: () => somarMeses(selecionado, 1),
      Home: () => inicioDaSemana(selecionado),
      End: () => somarDias(inicioDaSemana(selecionado), 6),
    };
    const destino = mapa[e.key];
    if (destino) {
      e.preventDefault();
      ir(destino());
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      aoAbrirDia();
    }
  };

  const semanas = Array.from({ length: 6 }, (_, i) => dias.slice(i * 7, i * 7 + 7));

  return (
    <section className="calendario" aria-label="Calendário">
      <div className="cabeca-mes">
        <h2 className="nome-mes" aria-live="polite">
          {nomeDoMes(selecionado)}
        </h2>
        <div className="navegacao-mes">
          <button
            type="button"
            className="botao-icone"
            aria-label="Mês anterior"
            title="Mês anterior (Page Up)"
            onClick={() => ir(somarMeses(selecionado, -1), false)}
          >
            ‹
          </button>
          <button type="button" className="botao" onClick={() => ir(hoje, false)}>
            hoje
          </button>
          <button
            type="button"
            className="botao-icone"
            aria-label="Próximo mês"
            title="Próximo mês (Page Down)"
            onClick={() => ir(somarMeses(selecionado, 1), false)}
          >
            ›
          </button>
        </div>
      </div>

      <div
        className="grade"
        role="grid"
        aria-label={`${nomeDoMes(selecionado)}. Setas mudam o dia, Page Up e Page Down mudam o mês, Enter abre o dia.`}
        ref={grade}
        onKeyDown={tecla}
      >
        <div className="semana cabeca-semana" role="row">
          {ORDEM_SEMANA.map((d) => (
            <div key={d} role="columnheader" className="nome-dia" aria-label={DIAS_SEMANA[d]}>
              {DIAS_SEMANA[d]!.slice(0, 3)}
            </div>
          ))}
        </div>
        {semanas.map((semana) => (
          <div className="semana" role="row" key={semana[0]}>
            {semana.map((data) => {
              const lista = porDia.get(data) ?? [];
              const pendentes = lista.filter((t) => t.status === 'pendente').length;
              const temAtraso = lista.some((t) => estaAtrasada(t, agora));
              const cabem = lista.length > maxLinhas ? Math.max(0, maxLinhas) : lista.length;
              const sobra = lista.length - cabem;
              const classes = [
                'celula',
                data.slice(0, 7) !== mesAtual ? 'fora-do-mes' : '',
                data === hoje ? 'hoje' : '',
                data === selecionado ? 'selecionado' : '',
              ].join(' ');
              const resumo =
                lista.length === 0
                  ? 'nada marcado'
                  : `${lista.length} ${lista.length === 1 ? 'tarefa' : 'tarefas'}, ${pendentes} ${pendentes === 1 ? 'pendente' : 'pendentes'}${temAtraso ? ', com atraso' : ''}`;
              return (
                <div role="gridcell" aria-selected={data === selecionado} key={data} className="celula-grade">
                  <button
                    type="button"
                    className={classes}
                    data-data={data}
                    tabIndex={data === selecionado ? 0 : -1}
                    aria-label={`${dataPorExtenso(data)}${data === hoje ? ', hoje' : ''}: ${resumo}`}
                    onClick={() => ir(data)}
                    onDoubleClick={aoAbrirDia}
                  >
                    <span className="cabeca-celula" aria-hidden="true">
                      <span className="numero-dia">{Number(data.slice(8))}</span>
                      {sobra > 0 && <span className="sobra">+{sobra}</span>}
                    </span>
                    <span className="itens-dia" aria-hidden="true">
                      {lista.slice(0, cabem).map((t) => (
                        <span
                          key={t.id}
                          className={[
                            'item-dia',
                            t.status === 'concluida' ? 'concluida' : '',
                            estaAtrasada(t, agora) ? 'atrasada' : '',
                          ].join(' ')}
                        >
                          {t.hora && <span className="hora-item">{t.hora}</span>}
                          {t.titulo}
                        </span>
                      ))}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
