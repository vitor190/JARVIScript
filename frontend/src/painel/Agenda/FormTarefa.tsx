// Formulário de criar/editar tarefa, num <dialog> modal (Esc fecha, foco preso dentro).
import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { PRIORIDADES, REPETICOES } from '../../../../shared/tipos';
import type { AlteracaoTarefa, NovaTarefa, Prioridade, Repeticao, Tarefa } from '../../../../shared/tipos';
import { chamarApi, textoDoErro } from '../../api';
import { NOMES_REPETICAO } from '../../../../shared/agenda';

export type PedidoForm = { modo: 'criar'; data: string } | { modo: 'editar'; tarefa: Tarefa };

interface Props {
  pedido: PedidoForm;
  aoFechar(): void;
  aoSalvar(t: Tarefa): void;
  aoExcluir(t: Tarefa): void;
}

const NOMES_PRIORIDADE: Record<Prioridade, string> = { baixa: 'Baixa', normal: 'Normal', alta: 'Alta' };

/** Opções de antecedência do lembrete. "padrao" só ao criar: a regra da API decide (na hora, se tiver hora). */
const LEMBRETES: { valor: string; nome: string }[] = [
  { valor: 'nenhum', nome: 'Sem lembrete' },
  { valor: '0', nome: 'Na hora' },
  { valor: '5', nome: '5 minutos antes' },
  { valor: '10', nome: '10 minutos antes' },
  { valor: '15', nome: '15 minutos antes' },
  { valor: '30', nome: '30 minutos antes' },
  { valor: '60', nome: '1 hora antes' },
  { valor: '120', nome: '2 horas antes' },
  { valor: '1440', nome: '1 dia antes' },
];

function lembreteParaTexto(min: number | null): string {
  return min === null ? 'nenhum' : String(min);
}

function textoParaLembrete(valor: string): number | null {
  return valor === 'nenhum' ? null : Number(valor);
}

export function FormTarefa({ pedido, aoFechar, aoSalvar, aoExcluir }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const ids = useId();
  const original = pedido.modo === 'editar' ? pedido.tarefa : null;

  const [titulo, setTitulo] = useState(original?.titulo ?? '');
  const [descricao, setDescricao] = useState(original?.descricao ?? '');
  const [data, setData] = useState(original ? (original.data ?? '') : pedido.modo === 'criar' ? pedido.data : '');
  const [hora, setHora] = useState(original?.hora ?? '');
  const [prioridade, setPrioridade] = useState<Prioridade>(original?.prioridade ?? 'normal');
  const [repeticao, setRepeticao] = useState<Repeticao>(original?.repeticao ?? 'nenhuma');
  const [lembrete, setLembrete] = useState(original ? lembreteParaTexto(original.lembreteMin) : 'padrao');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const el = dialogo.current;
    if (el && !el.open) el.showModal();
  }, []);

  const opcoesLembrete = [...LEMBRETES];
  if (!original) opcoesLembrete.unshift({ valor: 'padrao', nome: 'Padrão: na hora, se tiver hora' });
  if (!opcoesLembrete.some((o) => o.valor === lembrete)) {
    opcoesLembrete.push({ valor: lembrete, nome: `${lembrete} minutos antes` });
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      let salva: Tarefa;
      if (!original) {
        const corpo: NovaTarefa = { titulo, descricao, prioridade, repeticao };
        if (data) corpo.data = data;
        if (hora) corpo.hora = hora;
        if (lembrete !== 'padrao') corpo.lembreteMin = textoParaLembrete(lembrete);
        salva = await chamarApi<Tarefa>('/tarefas', 'POST', corpo);
      } else {
        // Só os campos que mudaram; vazio em data ou hora vira null (limpa).
        const corpo: AlteracaoTarefa = {};
        if (titulo !== original.titulo) corpo.titulo = titulo;
        if (descricao !== original.descricao) corpo.descricao = descricao;
        if ((data || null) !== original.data) corpo.data = data || null;
        if ((hora || null) !== original.hora) corpo.hora = hora || null;
        if (prioridade !== original.prioridade) corpo.prioridade = prioridade;
        if (repeticao !== original.repeticao) corpo.repeticao = repeticao;
        const min = textoParaLembrete(lembrete);
        if (min !== original.lembreteMin) corpo.lembreteMin = min;
        salva =
          Object.keys(corpo).length === 0
            ? original
            : await chamarApi<Tarefa>(`/tarefas/${original.id}`, 'PATCH', corpo);
      }
      dialogo.current?.close();
      aoSalvar(salva);
    } catch (falha) {
      setErro(textoDoErro(falha));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <dialog
      ref={dialogo}
      className="formulario"
      aria-labelledby={`${ids}-titulo`}
      onCancel={(e) => {
        e.preventDefault(); // Esc: fecha pelo React, para o foco voltar certo.
        dialogo.current?.close();
        aoFechar();
      }}
    >
      <form onSubmit={enviar} noValidate>
        <h2 id={`${ids}-titulo`}>{original ? 'Editar tarefa' : 'Nova tarefa'}</h2>

        <label htmlFor={`${ids}-t`}>Título</label>
        <input
          id={`${ids}-t`}
          type="text"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          autoFocus
          autoComplete="off"
          placeholder="Ex.: Entregar relatório"
        />

        <label htmlFor={`${ids}-d`}>Descrição</label>
        <textarea id={`${ids}-d`} rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} />

        <div className="campos-lado">
          <div>
            <label htmlFor={`${ids}-data`}>Dia</label>
            <input id={`${ids}-data`} type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${ids}-hora`}>Hora</label>
            <input id={`${ids}-hora`} type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
          </div>
        </div>
        <p className="dica">Dia em branco: vai para "Sem data". Hora sem dia: hoje, se ainda não passou; senão, amanhã.</p>

        <div className="campos-lado">
          <div>
            <label htmlFor={`${ids}-p`}>Prioridade</label>
            <select id={`${ids}-p`} value={prioridade} onChange={(e) => setPrioridade(e.target.value as Prioridade)}>
              {PRIORIDADES.map((p) => (
                <option key={p} value={p}>
                  {NOMES_PRIORIDADE[p]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${ids}-r`}>Repetição</label>
            <select id={`${ids}-r`} value={repeticao} onChange={(e) => setRepeticao(e.target.value as Repeticao)}>
              {REPETICOES.map((r) => (
                <option key={r} value={r}>
                  {NOMES_REPETICAO[r]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label htmlFor={`${ids}-l`}>Lembrete</label>
        <select id={`${ids}-l`} value={lembrete} onChange={(e) => setLembrete(e.target.value)}>
          {opcoesLembrete.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.nome}
            </option>
          ))}
        </select>

        {erro && (
          <p className="erro" role="alert">
            {erro}
          </p>
        )}

        <div className="acoes-form">
          {original && (
            <button
              type="button"
              className="botao botao-perigo"
              onClick={() => {
                dialogo.current?.close();
                aoExcluir(original);
              }}
            >
              Excluir
            </button>
          )}
          <span className="espaco" />
          <button
            type="button"
            className="botao"
            onClick={() => {
              dialogo.current?.close();
              aoFechar();
            }}
          >
            Cancelar
          </button>
          <button type="submit" className="botao botao-acao" disabled={enviando}>
            Salvar
          </button>
        </div>
      </form>
    </dialog>
  );
}
