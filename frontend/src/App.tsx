import { useCallback, useEffect, useState } from 'react';
import type { Tarefa } from '../../shared/tipos';
import { chamarApi } from './api';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'ok'; mensagem: string }
  | { tipo: 'erro'; detalhe: string };

export function App() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });

  useEffect(() => {
    chamarApi<{ mensagem: string }>('/saude')
      .then(({ mensagem }) => setEstado({ tipo: 'ok', mensagem }))
      .catch((erro: unknown) => setEstado({ tipo: 'erro', detalhe: String(erro) }));
  }, []);

  return (
    <main className="centro" aria-live="polite">
      <div>
        {estado.tipo === 'carregando' && <p className="secundario">Conectando…</p>}
        {estado.tipo === 'ok' && (
          <>
            <h1>{estado.mensagem}</h1>
            <TesteTarefas />
          </>
        )}
        {estado.tipo === 'erro' && (
          <p className="erro">
            Não consegui falar com o serviço interno do Jarvis. Feche e abra o app de novo.
            <br />
            <span className="secundario">{estado.detalhe}</span>
          </p>
        )}
      </div>
    </main>
  );
}

/** Teste provisório da Tarefa 02: cria e lista tarefas no banco. O painel de verdade chega na Tarefa 03. */
function TesteTarefas() {
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    chamarApi<Tarefa[]>('/tarefas')
      .then((lista) => {
        setTarefas(lista);
        setErro(null);
      })
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(carregar, [carregar]);

  const criar = () => {
    const agora = new Date();
    const hora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
    chamarApi<Tarefa>('/tarefas', 'POST', { titulo: `Tarefa de teste criada às ${hora}` })
      .then(carregar)
      .catch((e: unknown) => setErro(e instanceof Error ? e.message : String(e)));
  };

  return (
    <section className="teste-tarefas">
      <p className="secundario">Tarefas guardadas no banco: {tarefas.length}</p>
      <button type="button" onClick={criar}>
        Criar tarefa de teste
      </button>
      {erro && <p className="erro">{erro}</p>}
      <ul>
        {tarefas.map((t) => (
          <li key={t.id}>
            #{t.id} {t.titulo}
            {t.data && <span className="secundario"> · {t.data}{t.hora ? ` ${t.hora}` : ''}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
