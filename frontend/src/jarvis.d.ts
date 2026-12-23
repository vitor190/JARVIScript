export {};

declare global {
  interface Window {
    jarvis: {
      obterConexao(): Promise<{ endereco: string; token: string }>;
      sair(): Promise<void>;
    };
  }
}
