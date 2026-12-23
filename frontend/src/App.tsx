import { useEffect, useState } from 'react';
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
      {estado.tipo === 'carregando' && <p className="secundario">Conectando…</p>}
      {estado.tipo === 'ok' && <h1>{estado.mensagem}</h1>}
      {estado.tipo === 'erro' && (
        <p className="erro">
          Não consegui falar com o serviço interno do Jarvis. Feche e abra o app de novo.
          <br />
          <span className="secundario">{estado.detalhe}</span>
        </p>
      )}
    </main>
  );
}
