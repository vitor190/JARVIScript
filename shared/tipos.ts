// Tipos de dados usados pelo backend e pela tela (seção 5.1 da spec).

export type Prioridade = 'baixa' | 'normal' | 'alta';
export type Repeticao = 'nenhuma' | 'diaria' | 'dias_uteis' | 'semanal' | 'mensal';
export type StatusTarefa = 'pendente' | 'concluida';

export const PRIORIDADES: readonly Prioridade[] = ['baixa', 'normal', 'alta'];
export const REPETICOES: readonly Repeticao[] = ['nenhuma', 'diaria', 'dias_uteis', 'semanal', 'mensal'];

/** Datas sempre no fuso local, como texto: data AAAA-MM-DD, hora HH:MM. */
export interface Tarefa {
  id: number;
  titulo: string;
  descricao: string;
  data: string | null;
  hora: string | null;
  prioridade: Prioridade;
  repeticao: Repeticao;
  /** Antecedência em minutos; 0 = na hora; null = sem lembrete. */
  lembreteMin: number | null;
  /** AAAA-MM-DDTHH:MM, calculado. */
  lembrarEm: string | null;
  lembradoEm: string | null;
  status: StatusTarefa;
  criadaEm: string;
  concluidaEm: string | null;
}

/** Corpo de POST /api/tarefas. Só `titulo` é obrigatório. */
export interface NovaTarefa {
  titulo: string;
  descricao?: string;
  data?: string | null;
  hora?: string | null;
  prioridade?: Prioridade;
  repeticao?: Repeticao;
  lembreteMin?: number | null;
}

/** Corpo de PATCH /api/tarefas/:id. Campo ausente fica como está; `null` limpa. */
export type AlteracaoTarefa = Partial<NovaTarefa>;

export type ModoEscuta = 'sempre' | 'atalho';

/** Ajustes guardados na tabela `config`. */
export interface Ajustes {
  usarIa: boolean;
  /** `openrouter/free` ou um modelo terminado em `:free`. */
  modelo: string;
  modoEscuta: ModoEscuta;
  /** Id do microfone escolhido; null = o padrão do Windows. */
  microfone: string | null;
  vozLigada: boolean;
  /** Velocidade da fala, de 0.5 a 2. */
  velocidade: number;
  tratamento: string;
  saudacao: boolean;
  atalho: string;
  iniciarComWindows: boolean;
}

/** Resposta de GET e PATCH /api/config. */
export interface RespostaConfig extends Ajustes {
  temChave: boolean;
  usoIa: { hoje: number; limite: number };
}

/** Eventos que o backend manda pelo WebSocket /ws (seção 5.3). Nesta fase: recarregar dados e mostrar aviso. */
export type EventoServidor = { tipo: 'tarefas' } | { tipo: 'config' } | { tipo: 'aviso'; texto: string };
