// Mensagem de sistema (seção 5.5), montada a cada pedido, e o histórico curto enviado junto.
import { DIAS_SEMANA } from '../../../shared/agenda.js';
import { dataLocal, diaDaSemana, horaLocal, somarDias } from '../../../shared/datas.js';
import type { Mensagem, Tarefa } from '../../../shared/tipos.js';

/** Quantas tarefas pendentes vão no contexto. */
export const PENDENTES_MAXIMAS = 60;
/** Histórico: até 6 mensagens dos últimos 10 minutos. */
export const HISTORICO_IA_MENSAGENS = 6;
export const HISTORICO_IA_MINUTOS = 10;
/** Dias listados com o dia da semana, além de hoje. */
export const DIAS_LISTADOS = 14;

export interface MensagemIa {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ContextoPrompt {
  agora: Date;
  tratamento: string;
  /** Tarefas não excluídas (o prompt escolhe as pendentes e as concluídas hoje). */
  tarefas: Tarefa[];
}

/** Uma tarefa numa linha de JSON, só com o que a IA precisa. */
function linhaTarefa(t: Tarefa): string {
  return JSON.stringify({
    id: t.id,
    titulo: t.titulo,
    ...(t.descricao ? { descricao: t.descricao.length > 120 ? `${t.descricao.slice(0, 119)}…` : t.descricao } : {}),
    data: t.data,
    hora: t.hora,
    prioridade: t.prioridade,
    repeticao: t.repeticao,
    lembreteMin: t.lembreteMin,
    status: t.status,
  });
}

export function montarPromptSistema({ agora, tratamento, tarefas }: ContextoPrompt): string {
  const hoje = dataLocal(agora);
  const dias: string[] = [];
  for (let i = 0; i <= DIAS_LISTADOS; i++) {
    const data = somarDias(hoje, i);
    const rotulo = i === 0 ? ' (hoje)' : i === 1 ? ' (amanhã)' : '';
    dias.push(`${data} ${DIAS_SEMANA[diaDaSemana(data)]}${rotulo}`);
  }
  const pendentes = tarefas.filter((t) => t.status === 'pendente').slice(0, PENDENTES_MAXIMAS);
  const concluidasHoje = tarefas.filter((t) => t.status === 'concluida' && t.concluidaEm?.startsWith(hoje));

  return [
    `Você é o Jarvis, assistente pessoal de tarefas, em português do Brasil. Educado, calmo e objetivo, com humor discreto. Chame a pessoa de "${tratamento}".`,
    '',
    `Agora: ${hoje} (${DIAS_SEMANA[diaDaSemana(hoje)]}), ${horaLocal(agora)}, hora local.`,
    'Próximos dias (use estas datas, não calcule de cabeça):',
    ...dias,
    '',
    `Tarefas pendentes (${pendentes.length}${pendentes.length === PENDENTES_MAXIMAS ? ', só as primeiras' : ''}), uma por linha:`,
    ...(pendentes.length ? pendentes.map(linhaTarefa) : ['(nenhuma)']),
    '',
    'Concluídas hoje:',
    ...(concluidasHoje.length ? concluidasHoje.map(linhaTarefa) : ['(nenhuma)']),
    '',
    'O pedido vem de reconhecimento de voz e pode ter palavras trocadas ou mal escritas: "dezennove" é dezenove, "no eskele" é NoSQL. Entenda pela intenção.',
    '',
    'Responda SOMENTE com um objeto JSON neste formato:',
    '{"fala": "...", "acoes": [{"tipo": "criar", "id": null, "titulo": "...", "descricao": null, "data": "AAAA-MM-DD", "hora": "HH:MM", "prioridade": null, "repeticao": null, "lembreteMin": 0, "minutos": null}]}',
    '- tipo: criar, atualizar, concluir, reabrir, excluir, adiar (usa "minutos": soneca do lembrete) ou desfazer (recupera a última excluída).',
    '- Em cada ação, null = não mencionado (fica como está). "" em data ou hora = apagar esse campo.',
    '- prioridade: baixa, normal ou alta. repeticao: nenhuma, diaria, dias_uteis, semanal ou mensal. lembreteMin: minutos de antecedência (0 = na hora).',
    '- Sem ações (só conversa ou consulta): "acoes": [].',
    '',
    'Regras:',
    '- "fala" tem no máximo 3 frases curtas, sem listas, sem markdown e sem emoji: ela será lida em voz alta.',
    '- Use só ids que estão na lista acima. Nunca invente tarefa que não existe.',
    '- Excluir só com pedido claro de apagar ou excluir.',
    '- Na dúvida sobre o que a pessoa quer ou sobre qual tarefa, pergunte na "fala" e não faça nenhuma ação.',
    '- Não diga que fez algo que não está nas ações.',
  ].join('\n');
}

/**
 * Mensagens para a IA: sistema, até 6 mensagens dos últimos 10 minutos (já filtradas por quem chama)
 * e o pedido atual.
 */
export function montarMensagens(contexto: ContextoPrompt, historico: Mensagem[], pedido: string): MensagemIa[] {
  return [
    { role: 'system', content: montarPromptSistema(contexto) },
    ...historico.map((m): MensagemIa => ({ role: m.autor === 'usuario' ? 'user' : 'assistant', content: m.texto })),
    { role: 'user', content: pedido },
  ];
}
