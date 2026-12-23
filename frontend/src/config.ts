// Ajustes na tela: lê GET /api/config, recarrega a cada evento `config` e ao reconectar, e altera por PATCH.
import { useCallback, useEffect, useState } from 'react';
import type { Ajustes, RespostaConfig } from '../../shared/tipos';
import { chamarApi, textoDoErro } from './api';
import { ouvirConexao, ouvirEvento } from './ws';

export interface UsoConfig {
  config: RespostaConfig | null;
  erro: string | null;
  /** Grava os ajustes (vale na hora) e devolve a config nova. */
  alterar: (corpo: Partial<Ajustes>) => Promise<RespostaConfig>;
}

export function useConfig(): UsoConfig {
  const [config, setConfig] = useState<RespostaConfig | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    chamarApi<RespostaConfig>('/config')
      .then((c) => {
        setConfig(c);
        setErro(null);
      })
      .catch((e: unknown) => setErro(textoDoErro(e)));
  }, []);

  useEffect(carregar, [carregar]);
  useEffect(() => ouvirEvento('config', carregar), [carregar]);
  useEffect(
    () =>
      ouvirConexao((conectado) => {
        if (conectado) carregar();
      }),
    [carregar],
  );

  const alterar = useCallback(async (corpo: Partial<Ajustes>) => {
    const c = await chamarApi<RespostaConfig>('/config', 'PATCH', corpo);
    setConfig(c);
    return c;
  }, []);

  return { config, erro, alterar };
}
