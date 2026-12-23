// Interpretador local (plano B da seção 5.6): entende os pedidos principais sem IA.
// Função pura: devolve { fala, acoes } no mesmo formato da IA, ou null quando não entendeu.
import { somarDias, somarMinutos } from '../datas.js';
import type { Acao, Prioridade, RespostaJarvis, Tarefa, TipoAcao } from '../tipos.js';
import { buscarTarefa } from './buscaTarefa.js';
import { extrairDuracao, extrairTempo } from './extrairTempo.js';
import {
  descreverDia,
  descreverQuando,
  falaData,
  falaHora,
  juntarLista,
  resumoAtrasadas,
  resumoDaSemana,
  resumoDoDia,
  resumoProxima,
  tituloFalado,
} from './resumos.js';
import { capitalizar, normalizar } from './texto.js';

export interface ContextoInterpretador {
  /** Momento atual, AAAA-MM-DDTHH:MM (hora local). */
  agora: string;
  /** Tarefas não excluídas (pendentes e concluídas). */
  tarefas: Tarefa[];
  /** Como chamar a pessoa ("senhor"). */
  tratamento?: string;
}

/** Minutos da soneca quando o pedido não diz quantos. */
export const ADIAMENTO_PADRAO_MIN = 10;

/** Ação no formato da seção 5.5, com `null` em tudo que não foi mencionado. */
export function novaAcao(tipo: TipoAcao, campos: Partial<Omit<Acao, 'tipo'>> = {}): Acao {
  return {
    tipo,
    id: null,
    titulo: null,
    descricao: null,
    data: null,
    hora: null,
    prioridade: null,
    repeticao: null,
    lembreteMin: null,
    minutos: null,
    ...campos,
  };
}

// ───────────────────────── recortes de texto ─────────────────────────

/** Remove do texto original os trechos que a expressão acha no texto normalizado. */
function remover(texto: string, re: RegExp): string {
  const normal = normalizar(texto);
  const global = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let saida = '';
  let ultimo = 0;
  for (const m of normal.matchAll(global)) {
    if (m[0].length === 0) continue;
    saida += `${texto.slice(ultimo, m.index)} `;
    ultimo = m.index + m[0].length;
  }
  return (saida + texto.slice(ultimo)).replace(/\s+/g, ' ').trim();
}

/** Corta, repetidamente, o que a expressão (ancorada no início) achar. */
function cortarInicio(texto: string, re: RegExp): string {
  let atual = texto.trim();
  for (let i = 0; i < 10; i++) {
    const m = re.exec(normalizar(atual));
    if (!m || m[0].length === 0) break;
    atual = atual.slice(m[0].length).trim();
  }
  return atual;
}

/** Corta, repetidamente, o que a expressão (ancorada no fim) achar. */
function cortarFim(texto: string, re: RegExp): string {
  let atual = texto.trim();
  for (let i = 0; i < 10; i++) {
    const m = re.exec(normalizar(atual));
    if (!m || m[0].length === 0) break;
    atual = atual.slice(0, m.index).trim();
  }
  return atual;
}

const SOBRAS_INICIO =
  /^(?:[:,.;!-]+|(?:ai|aqui|pra mim|para mim|uma tarefa|a tarefa|nova tarefa|tarefa|um lembrete|o lembrete|lembrete|um compromisso|o compromisso|compromisso|uma nota|nota|na agenda|no calendario|que eu|que|eu|de|da|do|para|pra|tenho que|preciso|devo)(?![a-z0-9]))\s*/;
const SOBRAS_FIM = /\s*(?:[:,.;!?-]+|(?<![a-z0-9])(?:de|do|da|para|pra|no|na|em|e|que|as|a|o|ai|por favor))$/;

/** Título limpo: sem conectivos sobrando nas pontas e com maiúscula inicial. */
function limparTitulo(texto: string): string {
  return capitalizar(cortarFim(cortarInicio(texto, SOBRAS_INICIO), SOBRAS_FIM));
}

const ALVO_INICIO =
  /^(?:[:,.;!-]+|(?:a tarefa|tarefa|o lembrete|lembrete|o compromisso|compromisso|aquela|aquele|que|de|da|do|o|a|os|as|minha|meu)(?![a-z0-9]))\s*/;

/** O nome da tarefa citada num comando ("a tarefa do dentista" → "dentista"). */
function limparAlvo(texto: string): string {
  return cortarFim(cortarInicio(texto, ALVO_INICIO), SOBRAS_FIM);
}

// ───────────────────────── reconhecimento ─────────────────────────

const RE_DESFAZER = /^(?:desfaz|desfazer|desfaca|desfaz isso|volta atras|recupera|recuperar|restaura|restaurar|traz de volta)(?![a-z])/;
const RE_REABRIR_VERBO = /^(?:reabre|reabrir|reabra|desmarca|desmarque|desmarcar)(?![a-z])/;
const RE_REABRIR_COMO = /(?:^|\s)como (?:pendente|nao (?:feita|feito|concluida|concluido))(?![a-z]).*$/;
const RE_CONCLUIR_VERBO =
  /^(?:conclui|concluir|conclua|finaliza|finalize|finalizar|termina|termine|terminei|terminar|acabei(?: de)?|ja fiz|fiz|cumpri|feito|feita|pronto|pronta)(?![a-z])/;
const RE_CONCLUIR_COMO = /(?:^|\s)como (?:concluid[ao]|feit[ao]|terminad[ao]|finalizad[ao]|realizad[ao]|pront[ao])(?![a-z]).*$/;
const RE_MARCAR = /^(?:marca|marque|marcar|da|de|coloca|coloque|deixa|deixe|bota|bote|poe)(?![a-z])/;
const RE_EXCLUIR =
  /^(?:apaga|apague|apagar|exclui|exclua|excluir|remove|remova|remover|deleta|delete|deletar|cancela|cancele|cancelar|elimina|elimine|eliminar|descarta|descarte)(?![a-z])/;
const RE_ADIAR = /^(?:adia|adie|adiar|soneca|empurra|empurre)(?![a-z])/;
const RE_ATUALIZAR =
  /^(?:muda|mude|mudar|altera|altere|alterar|troca|troque|trocar|remarca|remarque|remarcar|reagenda|reagende|reagendar|passa|passe|move|mova|transfere|transfira|renomeia|renomeie|renomear)(?![a-z])/;
const RE_CRIAR =
  /^(?:me lembr(?:a|e|ar)|lembr(?:a|e)-me|lembra me|lembrete|me avis(?:a|e)|cri(?:a|e|ar)|adicion(?:a|e|ar)|anot(?:a|e|ar)|agend(?:a|e|ar)|marc(?:a|ar)|marque|coloc(?:a|ar)|coloque|registr(?:a|e|ar)|salv(?:a|e|ar)|inclu(?:i|a|ir)|bot(?:a|e)|poe|ponha|nova tarefa|tenho que|preciso|eu preciso|eu tenho que)(?![a-z])/;

const RE_PERGUNTA = /^(?:o que|oque|qual|quais|quanto|quantas|quantos|que|tenho|tem|como|quando|existe|ha|eu tenho|me (?:diz|diga|fala|fale|mostra)|lista|liste|resum)/;
const RE_ASSUNTO_AGENDA =
  /(?<![a-z])(?:tarefas?|tenho|agenda|compromissos?|marcad[oa]s?|fazer|programad[oa]s?|pendentes?|lembretes?|algo|alguma coisa|atrasad[oa]s?|proxim[oa]s?|planejad[oa]s?)(?![a-z])/;

const RE_HORAS = /(?<![a-z])(?:que horas (?:sao|e|eh)|que horas|horas sao|me (?:diz|diga|fala|fale) as horas)(?![a-z])/;
const RE_A_QUE_HORAS = /(?<![a-z])(?:a|as) que horas/;
const RE_DATA = /(?<![a-z])(?:que dia (?:e|eh) hoje|hoje e que dia|qual (?:e )?a data(?: de hoje)?|que data e hoje|em que dia estamos|que dia e hoje|qual o dia de hoje)(?![a-z])/;

// ───────────────────────── principal ─────────────────────────

/**
 * Entende um pedido em português sem IA. `null` = não é com ele (a IA ou uma resposta padrão cuidam).
 */
export function interpretar(texto: string, contexto: ContextoInterpretador): RespostaJarvis | null {
  const tratamento = contexto.tratamento?.trim() || 'senhor';
  const ctx: Contexto = { ...contexto, tratamento, hoje: contexto.agora.slice(0, 10) };

  // Tira "Jarvis", "por favor" e cumprimentos das pontas.
  let pedido = remover(texto, /(?<![a-z])por favor(?![a-z])/);
  pedido = cortarInicio(pedido, /^(?:[,.!:;-]+|(?:ei|oi|ok|ola|jarvis)(?![a-z]))\s*/);
  pedido = cortarFim(pedido, /\s*(?:[,.!:;]+|(?<![a-z])jarvis)$/);
  pedido = pedido.trim();
  if (!pedido) return null;
  const n = normalizar(pedido);
  const pergunta = /\?\s*$/.test(pedido) || RE_PERGUNTA.test(n);

  if (RE_HORAS.test(n) && !RE_A_QUE_HORAS.test(n)) return { fala: falaHora(ctx.agora, tratamento), acoes: [] };
  if (RE_DATA.test(n)) return { fala: falaData(ctx.agora, tratamento), acoes: [] };

  if (RE_DESFAZER.test(n)) return desfazer(ctx);
  if (RE_REABRIR_VERBO.test(n)) return reabrir(remover(pedido, RE_REABRIR_VERBO), ctx);
  if (RE_MARCAR.test(n) && RE_REABRIR_COMO.test(n)) return reabrir(remover(remover(pedido, RE_REABRIR_COMO), RE_MARCAR), ctx);
  if (RE_CONCLUIR_VERBO.test(n)) return concluir(remover(pedido, RE_CONCLUIR_VERBO), ctx);
  if (RE_MARCAR.test(n) && RE_CONCLUIR_COMO.test(n)) {
    return concluir(remover(remover(pedido, RE_CONCLUIR_COMO), RE_MARCAR), ctx);
  }
  if (RE_EXCLUIR.test(n)) return excluir(remover(pedido, RE_EXCLUIR), ctx);
  if (RE_ADIAR.test(n)) return adiarOuAtualizar(remover(pedido, RE_ADIAR), ctx);
  if (RE_ATUALIZAR.test(n)) return atualizar(remover(pedido, RE_ATUALIZAR), ctx, /^renome/.test(n));
  // "tenho que pagar a luz amanhã" cria; "tenho algo hoje?" é pergunta.
  const duvida = /\?\s*$/.test(pedido) || /(?<![a-z])(?:algo|alguma coisa|o que)(?![a-z])/.test(n);
  if (RE_CRIAR.test(n) && !(duvida && /^(?:tenho|eu tenho|preciso|eu preciso)/.test(n))) {
    return criar(remover(pedido, RE_CRIAR), ctx);
  }

  if (pergunta && RE_ASSUNTO_AGENDA.test(n)) return resumir(pedido, n, ctx);
  return null;
}

interface Contexto extends ContextoInterpretador {
  tratamento: string;
  hoje: string;
}

function resposta(fala: string, acoes: Acao[] = []): RespostaJarvis {
  return { fala, acoes };
}

// ───────────────────────── intenções ─────────────────────────

function criar(resto: string, ctx: Contexto): RespostaJarvis {
  let prioridade: Prioridade | null = null;
  const n = normalizar(resto);
  if (/(?<![a-z])(?:urgente|prioridade alta|alta prioridade|importante)(?![a-z])/.test(n)) prioridade = 'alta';
  else if (/(?<![a-z])(?:prioridade baixa|baixa prioridade|sem pressa)(?![a-z])/.test(n)) prioridade = 'baixa';
  const semPrioridade = remover(
    resto,
    /(?<![a-z])(?:(?:com |de )?(?:prioridade alta|alta prioridade|prioridade baixa|baixa prioridade)|urgente|importante|sem pressa)(?![a-z])/,
  );

  const tempo = extrairTempo(cortarInicio(semPrioridade, SOBRAS_INICIO), ctx.agora);
  const titulo = limparTitulo(tempo.resto);
  if (!titulo) return resposta(`Do que devo lembrar, ${ctx.tratamento}?`);

  let data = tempo.data;
  // Hora sem data: hoje, se ainda não passou; senão, amanhã (mesma regra da API).
  if (tempo.hora && !data) data = tempo.hora >= ctx.agora.slice(11, 16) ? ctx.hoje : somarDias(ctx.hoje, 1);
  const repeticao = tempo.repeticao ?? 'nenhuma';
  const quando = descreverQuando({ data, hora: tempo.hora, repeticao }, ctx.hoje);
  const acao = novaAcao('criar', {
    titulo,
    data,
    hora: tempo.hora,
    repeticao: tempo.repeticao,
    lembreteMin: tempo.lembreteMin,
    prioridade,
  });
  return resposta(`Anotado, ${ctx.tratamento}: ${tituloFalado(titulo)}, ${quando}.`, [acao]);
}

/** Acha a tarefa citada ou devolve a fala de dúvida (não achou, achou várias, não disse qual). */
function acharTarefa(
  texto: string,
  ctx: Contexto,
  status: 'pendente' | 'concluida',
  pergunta: string,
): { tarefa: Tarefa } | { fala: RespostaJarvis } {
  const alvo = limparAlvo(texto);
  if (!alvo) return { fala: resposta(pergunta) };
  const achado = buscarTarefa(alvo, ctx.tarefas, status);
  if (achado.tipo === 'uma') return { tarefa: achado.tarefa };
  if (achado.tipo === 'nenhuma') {
    return { fala: resposta(`Não achei nenhuma tarefa parecida com "${alvo}", ${ctx.tratamento}.`) };
  }
  const nomes = achado.tarefas.slice(0, 4).map((t) => {
    const quando = t.data ? ` (${descreverDia(t.data, ctx.hoje)}${t.hora ? ` às ${t.hora}` : ''})` : '';
    return `${tituloFalado(t.titulo)}${quando}`;
  });
  return { fala: resposta(`Achei mais de uma: ${juntarLista(nomes)}. Qual delas, ${ctx.tratamento}?`) };
}

function concluir(resto: string, ctx: Contexto): RespostaJarvis {
  const r = acharTarefa(resto, ctx, 'pendente', `Qual tarefa devo marcar como concluída, ${ctx.tratamento}?`);
  if ('fala' in r) return r.fala;
  const t = r.tarefa;
  return resposta(`Pronto, ${ctx.tratamento}: ${tituloFalado(t.titulo)} está concluída.`, [novaAcao('concluir', { id: t.id })]);
}

function reabrir(resto: string, ctx: Contexto): RespostaJarvis {
  const r = acharTarefa(resto, ctx, 'concluida', `Qual tarefa devo reabrir, ${ctx.tratamento}?`);
  if ('fala' in r) return r.fala;
  const t = r.tarefa;
  return resposta(`Certo, ${ctx.tratamento}: ${tituloFalado(t.titulo)} voltou a ficar pendente.`, [novaAcao('reabrir', { id: t.id })]);
}

function excluir(resto: string, ctx: Contexto): RespostaJarvis {
  const r = acharTarefa(resto, ctx, 'pendente', `Qual tarefa devo apagar, ${ctx.tratamento}?`);
  if ('fala' in r) return r.fala;
  const t = r.tarefa;
  return resposta(`Apaguei ${tituloFalado(t.titulo)}, ${ctx.tratamento}. Se foi engano, diga: desfazer.`, [
    novaAcao('excluir', { id: t.id }),
  ]);
}

function desfazer(ctx: Contexto): RespostaJarvis {
  return resposta(`Pronto, ${ctx.tratamento}: recuperei a última tarefa apagada.`, [novaAcao('desfazer')]);
}

/** "adia 15 minutos" é soneca; "adia o dentista para sexta" é remarcar. */
function adiarOuAtualizar(resto: string, ctx: Contexto): RespostaJarvis | null {
  const tempo = extrairTempo(resto, ctx.agora);
  const duracao = extrairDuracao(resto);
  if (tempo.achou && !tempo.relativo && !duracao) return atualizar(resto, ctx, false);

  const minutos = duracao?.minutos ?? ADIAMENTO_PADRAO_MIN;
  const alvo = limparAlvo(duracao ? duracao.resto : resto);
  let tarefa: Tarefa;
  if (alvo && !/^(?:isso|ele|ela|esse|essa|este|esta|lembrete|o lembrete|ai)$/.test(normalizar(alvo))) {
    const r = acharTarefa(alvo, ctx, 'pendente', '');
    if ('fala' in r) return r.fala;
    tarefa = r.tarefa;
  } else {
    // A última lembrada: o lembrete que tocou por último.
    const lembradas = ctx.tarefas
      .filter((t) => t.status === 'pendente' && t.lembradoEm !== null)
      .sort((a, b) => b.lembradoEm!.localeCompare(a.lembradoEm!) || b.id - a.id);
    if (lembradas.length === 0) {
      return resposta(`Nenhum lembrete tocou ainda, ${ctx.tratamento}. Diga qual tarefa devo adiar.`);
    }
    tarefa = lembradas[0]!;
  }
  const momento = somarMinutos(ctx.agora, minutos);
  const quando = momento.slice(0, 10) === ctx.hoje ? `às ${momento.slice(11)}` : `${descreverDia(momento.slice(0, 10), ctx.hoje)} às ${momento.slice(11)}`;
  return resposta(`Certo, ${ctx.tratamento}. Lembro de novo de ${tituloFalado(tarefa.titulo)} ${quando}.`, [
    novaAcao('adiar', { id: tarefa.id, minutos }),
  ]);
}

function atualizar(resto: string, ctx: Contexto, renomear: boolean): RespostaJarvis | null {
  // "muda o nome do dentista para consulta", "renomeia X para Y"
  const nome = /^(?:(?:o )?(?:nome|titulo) (?:da tarefa |do lembrete |de |do |da )?)?(.+?)\s+(?:para|pra)\s+(.+)$/.exec(normalizar(resto));
  if (nome && (renomear || /^(?:o )?(?:nome|titulo)(?![a-z])/.test(normalizar(resto)))) {
    const inicioAlvo = normalizar(resto).indexOf(nome[1]!);
    const alvo = resto.slice(inicioAlvo, inicioAlvo + nome[1]!.length);
    const novo = limparTitulo(resto.slice(resto.length - nome[2]!.length));
    const r = acharTarefa(alvo, ctx, 'pendente', `Qual tarefa devo renomear, ${ctx.tratamento}?`);
    if ('fala' in r) return r.fala;
    if (!novo) return resposta(`Qual é o novo nome, ${ctx.tratamento}?`);
    return resposta(`Certo, ${ctx.tratamento}: ${tituloFalado(r.tarefa.titulo)} agora se chama ${tituloFalado(novo)}.`, [
      novaAcao('atualizar', { id: r.tarefa.id, titulo: novo }),
    ]);
  }

  const tempo = extrairTempo(resto, ctx.agora);
  if (!tempo.achou) return null;
  const r = acharTarefa(tempo.resto, ctx, 'pendente', `Qual tarefa devo mudar, ${ctx.tratamento}?`);
  if ('fala' in r) return r.fala;
  const t = r.tarefa;
  const hora = tempo.hora ?? t.hora;
  let data = tempo.data ?? t.data;
  if (hora && !data) data = hora >= ctx.agora.slice(11, 16) ? ctx.hoje : somarDias(ctx.hoje, 1);
  const repeticao = tempo.repeticao ?? t.repeticao;
  const quando = descreverQuando({ data, hora, repeticao }, ctx.hoje);
  return resposta(`Certo, ${ctx.tratamento}: ${tituloFalado(t.titulo)} passou para ${quando}.`, [
    novaAcao('atualizar', {
      id: t.id,
      data: tempo.data,
      hora: tempo.hora,
      repeticao: tempo.repeticao,
      lembreteMin: tempo.lembreteMin,
    }),
  ]);
}

function resumir(pedido: string, n: string, ctx: Contexto): RespostaJarvis {
  const { tarefas, agora, tratamento } = ctx;
  if (/(?<![a-z])atrasad/.test(n)) return resposta(resumoAtrasadas(tarefas, agora, tratamento));
  if (/(?<![a-z])(?:proxim[oa]s? (?:tarefa|compromisso|lembrete|coisa)|qual (?:e )?a proxima|o que vem (?:agora|depois|a seguir))/.test(n)) {
    return resposta(resumoProxima(tarefas, agora, tratamento));
  }
  if (/(?<![a-z])(?:semana que vem|proxima semana)(?![a-z])/.test(n)) {
    return resposta(resumoDaSemana(tarefas, agora, tratamento, true));
  }
  if (/(?<![a-z])semana(?![a-z])/.test(n)) return resposta(resumoDaSemana(tarefas, agora, tratamento));
  const data = extrairTempo(pedido, agora).data ?? ctx.hoje;
  return resposta(resumoDoDia(tarefas, data, agora, tratamento));
}
