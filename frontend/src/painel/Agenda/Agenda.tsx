// Aba Agenda: calendário do mês, coluna do dia, listas e formulário.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dataLocal, momentoLocal } from '../../../../shared/datas';
import type { Tarefa } from '../../../../shared/tipos';
import { chamarApi, textoDoErro } from '../../api';
import { ouvirConexao, ouvirEvento } from '../../ws';
import { Calendario } from './Calendario';
import { Dia } from './Dia';
import { FormTarefa } from './FormTarefa';
import type { PedidoForm } from './FormTarefa';
import { Listas } from './Listas';
import type { AcoesTarefa } from './LinhaTarefa';

interface Aviso {
  id: number;
  texto: string;
  /** Mostra o botão Desfazer (depois de excluir). */
  desfazer: boolean;
}

const DURACAO_AVISO_MS = 10_000;

/** Aviso de que o pedido foi respondido pelo plano B (o backend começa esses avisos assim). */
export function ehAvisoSemIa(texto: string): boolean {
  return texto.startsWith('Respondi sem IA');
}

export function Agenda() {
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => momentoLocal(new Date()));
  const hoje = agora.slice(0, 10);
  const [selecionado, setSelecionado] = useState(() => dataLocal(new Date()));
  const [form, setForm] = useState<PedidoForm | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const botaoDesfazer = useRef<HTMLButtonElement>(null);
  const colunaDia = useRef<HTMLElement>(null);
  const focarDesfazer = useRef(false);
  const avisoEmFoco = useRef(false);

  const carregar = useCallback(() => {
    chamarApi<Tarefa[]>('/tarefas')
      .then((lista) => {
        setTarefas(lista);
        setErroCarga(null);
        setCarregou(true);
      })
      .catch((e: unknown) => setErroCarga(textoDoErro(e)));
  }, []);

  // Carrega ao abrir, a cada evento `tarefas` e ao reconectar (pode ter perdido eventos).
  useEffect(() => ouvirEvento('tarefas', () => carregar()), [carregar]);
  // Lembrete que acabou de tocar também aparece aqui, se o painel estiver aberto.
  // Avisos de "respondi sem IA" ficam no topo do painel (Painel.tsx); aqui, os de lembrete.
  useEffect(
    () =>
      ouvirEvento('aviso', (e) => {
        if (!ehAvisoSemIa(e.texto)) setAviso({ id: Date.now(), texto: e.texto, desfazer: false });
      }),
    [],
  );
  useEffect(
    () =>
      ouvirConexao((ok) => {
        if (ok) carregar();
      }),
    [carregar],
  );
  useEffect(carregar, [carregar]);

  // Relógio da tela: atrasadas e "hoje" mudam sozinhos.
  useEffect(() => {
    const id = setInterval(() => setAgora(momentoLocal(new Date())), 20_000);
    return () => clearInterval(id);
  }, []);

  // Aviso some sozinho, mas não enquanto o foco ou o mouse estão nele.
  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => {
      if (avisoEmFoco.current) return;
      setAviso((atual) => (atual?.id === aviso.id ? null : atual));
    }, DURACAO_AVISO_MS);
    return () => clearTimeout(id);
  }, [aviso]);

  useEffect(() => {
    if (aviso?.desfazer && focarDesfazer.current) {
      focarDesfazer.current = false;
      botaoDesfazer.current?.focus();
    }
  }, [aviso]);

  const avisar = (texto: string, desfazer = false) => setAviso({ id: Date.now(), texto, desfazer });

  const desfazer = useCallback(() => {
    const focoNoAviso = avisoEmFoco.current;
    chamarApi<Tarefa>('/tarefas/desfazer', 'POST')
      .then((t) => {
        avisar(`"${t.titulo}" voltou.`);
        carregar();
      })
      .catch((e: unknown) => avisar(`Não consegui desfazer: ${textoDoErro(e)}`))
      .finally(() => {
        if (focoNoAviso) colunaDia.current?.focus();
      });
  }, [carregar]);

  // Ctrl+Z fora de campos de texto também desfaz a última exclusão.
  useEffect(() => {
    const tecla = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey && e.key.toLowerCase() === 'z') || !aviso?.desfazer) return;
      const alvo = e.target as HTMLElement;
      if (alvo.closest('input, textarea, select, dialog')) return;
      e.preventDefault();
      desfazer();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [aviso, desfazer]);

  const acoes: AcoesTarefa = {
    editar: (t) => setForm({ modo: 'editar', tarefa: t }),
    alternar: (t) => {
      const rota = t.status === 'pendente' ? 'concluir' : 'reabrir';
      chamarApi(`/tarefas/${t.id}/${rota}`, 'POST')
        .then(carregar)
        .catch((e: unknown) => avisar(`Não consegui ${rota === 'concluir' ? 'concluir' : 'reabrir'}: ${textoDoErro(e)}`));
    },
    excluir: (t) => {
      chamarApi(`/tarefas/${t.id}`, 'DELETE')
        .then(() => {
          focarDesfazer.current = true;
          avisar(`"${t.titulo}" excluída.`, true);
          carregar();
        })
        .catch((e: unknown) => avisar(`Não consegui excluir: ${textoDoErro(e)}`));
    },
  };

  const doDia = useMemo(() => tarefas.filter((t) => t.data === selecionado), [tarefas, selecionado]);

  const abrirDia = () => {
    const alvo = colunaDia.current?.querySelector<HTMLElement>('.lista-dia button, .nova-tarefa');
    (alvo ?? colunaDia.current)?.focus();
  };

  return (
    <div className="agenda">
      <Calendario
        tarefas={tarefas}
        selecionado={selecionado}
        hoje={hoje}
        agora={agora}
        aoSelecionar={setSelecionado}
        aoAbrirDia={abrirDia}
      />
      <aside className="lateral">
        <Dia
          ref={colunaDia}
          data={selecionado}
          hoje={hoje}
          agora={agora}
          tarefas={doDia}
          carregou={carregou}
          acoes={acoes}
          aoNova={() => setForm({ modo: 'criar', data: selecionado })}
        />
        <Listas tarefas={tarefas} hoje={hoje} agora={agora} acoes={acoes} />
        {erroCarga && (
          <p className="erro" role="alert">
            {erroCarga}
          </p>
        )}
      </aside>

      {form && (
        <FormTarefa
          pedido={form}
          aoFechar={() => setForm(null)}
          aoSalvar={(t) => {
            setForm(null);
            if (t.data) setSelecionado(t.data);
            carregar();
          }}
          aoExcluir={(t) => {
            setForm(null);
            acoes.excluir(t);
          }}
        />
      )}

      <div className="avisos" aria-live="polite">
        {aviso && (
          <div
            className="aviso"
            onFocus={() => (avisoEmFoco.current = true)}
            onBlur={() => (avisoEmFoco.current = false)}
            onMouseEnter={() => (avisoEmFoco.current = true)}
            onMouseLeave={() => (avisoEmFoco.current = false)}
          >
            <span>{aviso.texto}</span>
            {aviso.desfazer && (
              <button ref={botaoDesfazer} type="button" className="botao botao-acao" onClick={desfazer}>
                Desfazer
              </button>
            )}
            <button
              type="button"
              className="botao-icone"
              aria-label="Fechar aviso"
              onClick={() => {
                avisoEmFoco.current = false;
                setAviso(null);
                colunaDia.current?.focus();
              }}
            >
              ×
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
