let conexao: Promise<{ endereco: string; token: string }> | null = null;

/** Chama a API local com o token desta abertura. */
export async function chamarApi<T>(caminho: string): Promise<T> {
  conexao ??= window.jarvis.obterConexao();
  const { endereco, token } = await conexao;
  const resposta = await fetch(`${endereco}/api${caminho}`, {
    headers: { 'x-jarvis-token': token },
  });
  if (!resposta.ok) throw new Error(`A API respondeu ${resposta.status}.`);
  return (await resposta.json()) as T;
}
