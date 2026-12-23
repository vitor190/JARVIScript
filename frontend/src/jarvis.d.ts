export {};

declare global {
  interface Window {
    jarvis: {
      obterConexao(): Promise<{ endereco: string; token: string }>;
      sair(): Promise<void>;
      salvarChave(chave: string): Promise<{ ok: boolean; mensagem?: string }>;
      apagarChave(): Promise<{ ok: boolean }>;
    };
  }
}
