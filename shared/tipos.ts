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
  /** Atalho global no formato do Electron ("Ctrl+Shift+J"). */
  atalho: string;
  iniciarComWindows: boolean;
  /** As boas-vindas (3 passos) já foram feitas ou puladas. Apagar os dados do app volta a false. */
  boasVindasConcluidas: boolean;
}

/** Resposta de GET e PATCH /api/config. */
export interface RespostaConfig extends Ajustes {
  temChave: boolean;
  usoIa: { hoje: number; limite: number };
  /** O atalho não pôde ser registrado (ocupado por outro programa ou inválido): problema e solução. */
  avisoAtalho: string | null;
}

/** Resposta de POST /api/config/testar-chave e POST /api/voz/testar. */
export interface ResultadoTesteChave {
  ok: boolean;
  mensagem: string;
}

/** De onde veio a resposta do Jarvis (seção 5.3). */
export type FonteResposta = 'ia' | 'local' | 'sistema';

/** Estados da conversa (seção 5.4). */
export type EstadoJarvis = 'carregando' | 'dormindo' | 'ouvindo' | 'pensando' | 'falando' | 'mudo';

/** Eventos que o backend manda pelo WebSocket /ws (seção 5.3). */
export type EventoServidor =
  | { tipo: 'tarefas' }
  | { tipo: 'config' }
  | { tipo: 'aviso'; texto: string }
  | { tipo: 'resposta'; texto: string; fonte: FonteResposta }
  | { tipo: 'estado'; estado: EstadoJarvis; detalhe: string }
  /** Uma frase da fala `fala`, em WAV (base64). `ultimo` marca a última frase dessa fala. */
  | { tipo: 'audio'; fala: number; wav: string; ultimo: boolean }
  /** Sem a voz própria: a janela fala o texto com `speechSynthesis`, na velocidade dos ajustes. */
  | { tipo: 'falaSistema'; fala: number; texto: string; velocidade: number }
  | { tipo: 'pararAudio' }
  /** O que ele ouviu com o nome "Jarvis" (`texto`) e o pedido sem o nome (`pedido`, vazio se só chamou). */
  | { tipo: 'transcricao'; texto: string; pedido: string };

/**
 * Mensagens JSON da janela para o backend pelo /ws (seção 5.3). O áudio do microfone vai em quadros binários
 * (PCM 16 bits, mono, 16 kHz). `erroMic` avisa que o microfone não abriu (texto com problema e solução).
 */
export type MensagemJanela =
  | { tipo: 'parar' }
  | { tipo: 'fimFala'; fala: number }
  | { tipo: 'ativar' }
  | { tipo: 'mudo'; valor: boolean }
  | { tipo: 'erroMic'; texto: string };

/** Tipos de ação no formato da IA (seção 5.5). */
export type TipoAcao = 'criar' | 'atualizar' | 'concluir' | 'reabrir' | 'excluir' | 'adiar' | 'desfazer';

/**
 * Uma ação pedida pela IA ou pelo interpretador local (seção 5.5).
 * `null` = não mencionado; `""` em data ou hora = apagar.
 */
export interface Acao {
  tipo: TipoAcao;
  id: number | null;
  titulo: string | null;
  descricao: string | null;
  data: string | null;
  hora: string | null;
  prioridade: Prioridade | null;
  repeticao: Repeticao | null;
  lembreteMin: number | null;
  /** Só em `adiar`. */
  minutos: number | null;
}

/** Resposta da IA ou do interpretador local: o que dizer e o que fazer. */
export interface RespostaJarvis {
  fala: string;
  acoes: Acao[];
}

/** Uma linha da tabela `mensagens` (histórico da conversa). */
export interface Mensagem {
  id: number;
  autor: 'usuario' | 'jarvis';
  texto: string;
  /** Só nas mensagens do Jarvis. */
  fonte: FonteResposta | null;
  /** AAAA-MM-DDTHH:MM:SS, hora local. */
  em: string;
}

/** Resposta de POST /api/conversa. */
export interface RespostaConversa {
  pedido: Mensagem;
  resposta: Mensagem;
}
