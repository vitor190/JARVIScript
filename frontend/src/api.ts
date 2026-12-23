let conexao: Promise<{ endereco: string; token: string }> | null = null;

/** Chama a API local com o token desta abertura. Erros trazem a mensagem do backend. */
export async function chamarApi<T>(caminho: string, metodo = 'GET', corpo?: unknown): Promise<T> {
  conexao ??= window.jarvis.obterConexao();
  const { endereco, token } = await conexao;
  const resposta = await fetch(`${endereco}/api${caminho}`, {
    method: metodo,
    headers: {
      'x-jarvis-token': token,
      ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  if (!resposta.ok) {
    const erro = (await resposta.json().catch(() => null)) as { message?: string } | null;
    throw new Error(erro?.message ?? `A API respondeu ${resposta.status}.`);
  }
  return (await resposta.json()) as T;
}
