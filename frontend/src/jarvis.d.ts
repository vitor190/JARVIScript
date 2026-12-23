export {};

export interface LayoutWidget {
  lado: 'esquerda' | 'direita';
  vertical: 'topo' | 'base';
}

declare global {
  interface Window {
    jarvis: {
      obterConexao(): Promise<{ endereco: string; token: string }>;
      salvarChave(chave: string): Promise<{ ok: boolean; mensagem?: string }>;
      apagarChave(): Promise<{ ok: boolean }>;
      widget: {
        balao(tamanho: { largura: number; altura: number } | null): Promise<LayoutWidget>;
        arrastar(fase: 'inicio' | 'mover' | 'fim', dx?: number, dy?: number): void;
        menu(): void;
        abrirPainel(): void;
        aoMudarLayout(ouvinte: (layout: LayoutWidget) => void): () => void;
      };
    };
  }
}
