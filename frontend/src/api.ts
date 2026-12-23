export interface Conexao {
  endereco: string;
  token: string;
}

let conexao: Promise<Conexao> | null = null;

/** Endereço do backend local e token desta abertura (pedidos ao processo principal só uma vez). */
export function obterConexao(): Promise<Conexao> {
  conexao ??= window.jarvis.obterConexao();
  return conexao;
}

/** Chama a API local com o token desta abertura. Erros trazem a mensagem do backend. */
export async function chamarApi<T>(caminho: string, metodo = 'GET', corpo?: unknown): Promise<T> {
  const { endereco, token } = await obterConexao();
  let resposta: Response;
  try {
    resposta = await fetch(`${endereco}/api${caminho}`, {
      method: metodo,
      headers: {
        'x-jarvis-token': token,
        ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new Error('Não consegui falar com o serviço interno do Jarvis. Feche e abra o app de novo.');
  }
  if (!resposta.ok) {
    const erro = (await resposta.json().catch(() => null)) as { message?: string } | null;
    throw new Error(erro?.message ?? `A API respondeu ${resposta.status}.`);
  }
  return (await resposta.json()) as T;
}

/** Mensagem legível de um erro qualquer. */
export function textoDoErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}
