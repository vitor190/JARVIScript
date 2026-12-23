// Assistente: recebe o pedido em texto, entende (por ora, só o interpretador local), executa as ações
// pelas mesmas regras da API, grava a conversa e avisa as janelas com o evento `resposta`.
import { Inject, Injectable } from '@nestjs/common';
import { carimboLocal, momentoLocal } from '../../../shared/datas.js';
import { interpretar } from '../../../shared/interpretador/interpretar.js';
import type { Acao, FonteResposta, Mensagem, RespostaConversa, RespostaJarvis } from '../../../shared/tipos.js';
import { BANCO, Banco } from '../banco/banco.js';
import { ConfigService } from '../config/config.service.js';
import { EventosJarvis } from '../eventos.js';
import { RELOGIO } from '../relogio.js';
import type { Relogio } from '../relogio.js';
import { ErroRegra } from '../tarefas/regras.js';
import { ErroNaoEncontrado, TarefasService } from '../tarefas/tarefas.service.js';

/** Tamanho máximo de um pedido escrito. */
export const PEDIDO_MAXIMO = 500;
/** Quantas mensagens o histórico devolve (as mais recentes). */
export const HISTORICO_MAXIMO = 200;

export const FALA_FALHA = 'Não consegui fazer isso';

/** Resposta quando o interpretador local não entende (e a IA ainda não existe). */
export function falaNaoEntendi(tratamento: string): string {
  return (
    `Desculpe, ${tratamento}, isso eu ainda não sei responder sem a IA. ` +
    'Posso anotar, concluir, mudar ou apagar tarefas, e dizer o que há para hoje ou para a semana.'
  );
}

/** Corpo de uma criação ou alteração: só os campos mencionados; `""` em data ou hora vira `null` (apagar). */
function corpoDaAcao(acao: Acao): Record<string, unknown> {
  const corpo: Record<string, unknown> = {};
  for (const campo of ['titulo', 'descricao', 'data', 'hora', 'prioridade', 'repeticao', 'lembreteMin'] as const) {
    const valor = acao[campo];
    if (valor === null || valor === undefined) continue;
    corpo[campo] = (campo === 'data' || campo === 'hora') && valor === '' ? null : valor;
  }
  return corpo;
}

function exigirId(acao: Acao): number {
  if (typeof acao.id !== 'number' || !Number.isInteger(acao.id)) {
    throw new ErroRegra(`a ação "${acao.tipo}" veio sem dizer qual tarefa.`);
  }
  return acao.id;
}

function motivo(erro: unknown): string {
  let texto = erro instanceof Error ? erro.message : String(erro);
  // No meio da frase: "A tarefa…" vira "a tarefa…" (siglas ficam).
  if (texto.length > 1 && !/[A-Z]/.test(texto[1]!)) texto = texto[0]!.toLowerCase() + texto.slice(1);
  return texto.endsWith('.') ? texto : `${texto}.`;
}

@Injectable()
export class AssistenteService {
  constructor(
    @Inject(BANCO) private readonly banco: Banco,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
    @Inject(TarefasService) private readonly tarefas: TarefasService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  /** Histórico, do mais antigo ao mais novo (só as últimas mensagens). */
  historico(): Mensagem[] {
    const linhas = this.banco.db
      .prepare('SELECT id, autor, texto, fonte, em FROM mensagens ORDER BY id DESC LIMIT ?')
      .all(HISTORICO_MAXIMO) as unknown as Mensagem[];
    return linhas.reverse().map((m) => ({ ...m }));
  }

  /** Apaga toda a conversa. Devolve quantas mensagens saíram. */
  limpar(): { apagadas: number } {
    const r = this.banco.db.prepare('DELETE FROM mensagens').run();
    return { apagadas: Number(r.changes) };
  }

  private gravar(autor: Mensagem['autor'], texto: string, fonte: FonteResposta | null): Mensagem {
    const em = carimboLocal(this.relogio.agora());
    const r = this.banco.db
      .prepare('INSERT INTO mensagens (autor, texto, fonte, em) VALUES (?, ?, ?, ?)')
      .run(autor, texto, fonte, em);
    return { id: Number(r.lastInsertRowid), autor, texto, fonte, em };
  }

  /** Pedido digitado (ou, mais tarde, falado): entende, executa, grava e avisa as janelas. */
  pedir(entrada: unknown): RespostaConversa {
    if (typeof entrada !== 'string' || entrada.trim().length === 0) {
      throw new ErroRegra('Escreva o pedido: o texto não pode ficar vazio.');
    }
    const texto = entrada.trim();
    if (texto.length > PEDIDO_MAXIMO) {
      throw new ErroRegra(`O pedido pode ter no máximo ${PEDIDO_MAXIMO} caracteres (veio com ${texto.length}).`);
    }
    const pedido = this.gravar('usuario', texto, null);
    const tratamento = this.config.ajustes().tratamento;
    const entendido = interpretar(texto, {
      agora: momentoLocal(this.relogio.agora()),
      tarefas: this.tarefas.listar(),
      tratamento,
    });
    const fala = entendido ? this.executar(entendido) : falaNaoEntendi(tratamento);
    const fonte: FonteResposta = 'local';
    const resposta = this.gravar('jarvis', fala, fonte);
    this.eventos.emit('resposta', { texto: fala, fonte });
    return { pedido, resposta };
  }

  /**
   * Executa as ações em ordem, pelas mesmas regras da API. Nunca mente: se uma falhar,
   * para ali e a fala vira "Não consegui fazer isso" com o motivo. Devolve a fala final.
   */
  executar(resposta: RespostaJarvis): string {
    for (const acao of resposta.acoes) {
      try {
        this.executarAcao(acao);
      } catch (erro) {
        if (erro instanceof ErroRegra || erro instanceof ErroNaoEncontrado) return `${FALA_FALHA}: ${motivo(erro)}`;
        console.error('[assistente] Falha inesperada ao executar ação:', erro);
        return `${FALA_FALHA}: houve um erro interno.`;
      }
    }
    return resposta.fala;
  }

  private executarAcao(acao: Acao): void {
    switch (acao.tipo) {
      case 'criar':
        this.tarefas.criar(corpoDaAcao(acao));
        return;
      case 'atualizar':
        this.tarefas.alterar(exigirId(acao), corpoDaAcao(acao));
        return;
      case 'concluir':
        this.tarefas.concluir(exigirId(acao));
        return;
      case 'reabrir':
        this.tarefas.reabrir(exigirId(acao));
        return;
      case 'excluir':
        this.tarefas.excluir(exigirId(acao));
        return;
      case 'adiar':
        this.tarefas.adiar(exigirId(acao), acao.minutos);
        return;
      case 'desfazer':
        this.tarefas.desfazer();
        return;
      default:
        throw new ErroRegra(`não sei fazer a ação "${String((acao as { tipo: unknown }).tipo)}".`);
    }
  }
}
