// Lembretes: a cada 5 s procura os vencidos, marca `lembradoEm` e avisa (notificação do Windows e janelas).
import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { dataCurta } from '../../../shared/agenda.js';
import { carimboLocal, momentoLocal, somarDias } from '../../../shared/datas.js';
import type { Tarefa } from '../../../shared/tipos.js';
import { BANCO, Banco } from '../banco/banco.js';
import { EventosJarvis } from '../eventos.js';
import type { AvisoLembrete } from '../eventos.js';
import { RELOGIO } from '../relogio.js';
import type { Relogio } from '../relogio.js';
import { ErroNaoEncontrado, TarefasService } from '../tarefas/tarefas.service.js';

export const INTERVALO_VERIFICACAO_MS = 5_000;
export const MINUTOS_SONECA = 10;
export const TITULO_PERDIDOS = 'Enquanto o computador estava desligado…';
/** Quantas tarefas o aviso dos perdidos lista pelo nome; o resto vira "e mais N". */
const MAXIMO_NO_AVISO = 5;

/** "hoje às 15:00", "amanhã", "qua 23/12 às 09:00". */
export function quandoTexto(t: Pick<Tarefa, 'data' | 'hora'>, agora: string): string {
  const hoje = agora.slice(0, 10);
  if (t.data === null) return '';
  const dia = t.data === hoje ? 'hoje' : t.data === somarDias(hoje, 1) ? 'amanhã' : t.data === somarDias(hoje, -1) ? 'ontem' : dataCurta(t.data, hoje);
  return t.hora ? `${dia} às ${t.hora}` : dia;
}

/** Monta o título e o corpo do aviso de um lembrete, ou do aviso único dos perdidos. */
export function montarAviso(tarefas: Tarefa[], perdidos: boolean, agora: string): AvisoLembrete {
  if (!perdidos) {
    const t = tarefas[0]!;
    const quando = quandoTexto(t, agora);
    const primeiraLinha = t.descricao.split('\n')[0]?.trim() ?? '';
    const corpo = [quando && quando[0]!.toUpperCase() + quando.slice(1), primeiraLinha].filter(Boolean).join(' · ');
    return { tarefas, perdidos, titulo: `Lembrete: ${t.titulo}`, corpo };
  }
  const linhas = tarefas.slice(0, MAXIMO_NO_AVISO).map((t) => {
    const quando = quandoTexto(t, agora);
    return quando ? `${t.titulo} (${quando})` : t.titulo;
  });
  const resto = tarefas.length - MAXIMO_NO_AVISO;
  if (resto > 0) linhas.push(`e mais ${resto}`);
  return { tarefas, perdidos, titulo: TITULO_PERDIDOS, corpo: linhas.join('\n') };
}

@Injectable()
export class LembretesService implements OnApplicationBootstrap, OnModuleDestroy {
  private temporizador: NodeJS.Timeout | null = null;

  constructor(
    @Inject(BANCO) private readonly banco: Banco,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
    @Inject(TarefasService) private readonly tarefas: TarefasService,
  ) {}

  /** Ao abrir: avisa juntos os perdidos com o computador desligado e começa a verificar a cada 5 s. */
  onApplicationBootstrap(): void {
    this.verificarAoAbrir();
    this.temporizador = setInterval(() => this.verificar(), INTERVALO_VERIFICACAO_MS);
    this.temporizador.unref();
  }

  onModuleDestroy(): void {
    if (this.temporizador) clearInterval(this.temporizador);
    this.temporizador = null;
  }

  /**
   * Marca `lembradoEm` dos lembretes vencidos até `limite` (inclusive) e devolve essas tarefas.
   * Vencido = pendente, não excluída, `lembrarEm <= limite` e `lembradoEm` nulo.
   * Marca antes de avisar, num único UPDATE, para nunca tocar duas vezes.
   */
  private marcarVencidos(limite: string, inclusive: boolean): Tarefa[] {
    const comparacao = inclusive ? '<=' : '<';
    const linhas = this.banco.db
      .prepare(
        `UPDATE tarefas SET lembradoEm = ?
         WHERE status = 'pendente' AND excluidaEm IS NULL AND lembradoEm IS NULL
           AND lembrarEm IS NOT NULL AND lembrarEm ${comparacao} ?
         RETURNING id`,
      )
      .all(carimboLocal(this.relogio.agora()), limite) as { id: number }[];
    return linhas
      .map((l) => this.tarefas.obter(l.id))
      .sort((a, b) => (a.lembrarEm ?? '').localeCompare(b.lembrarEm ?? '') || a.id - b.id);
  }

  /** Uma rodada: cada lembrete vencido vira um aviso. Devolve os avisos emitidos. */
  verificar(): AvisoLembrete[] {
    const agora = momentoLocal(this.relogio.agora());
    const vencidos = this.marcarVencidos(agora, true);
    if (vencidos.length === 0) return [];
    const avisos = vencidos.map((t) => montarAviso([t], false, agora));
    this.eventos.emit('tarefas');
    for (const aviso of avisos) this.eventos.emit('lembrete', aviso);
    return avisos;
  }

  /**
   * Na abertura: os que venceram antes deste minuto foram perdidos com o computador desligado
   * e saem juntos num único aviso. Os do minuto atual seguem o caminho normal.
   */
  verificarAoAbrir(): AvisoLembrete[] {
    const agora = momentoLocal(this.relogio.agora());
    const perdidos = this.marcarVencidos(agora, false);
    const avisos: AvisoLembrete[] = [];
    if (perdidos.length > 0) {
      const aviso = montarAviso(perdidos, true, agora);
      this.eventos.emit('tarefas');
      this.eventos.emit('lembrete', aviso);
      avisos.push(aviso);
    }
    return [...avisos, ...this.verificar()];
  }

  /** Soneca: cada tarefa volta a tocar daqui a 10 minutos. Ignora as que não existem mais. */
  adiar(ids: number[], minutos = MINUTOS_SONECA): Tarefa[] {
    const adiadas: Tarefa[] = [];
    for (const id of ids) {
      try {
        adiadas.push(this.tarefas.adiar(id, minutos));
      } catch (erro) {
        if (!(erro instanceof ErroNaoEncontrado)) throw erro;
      }
    }
    return adiadas;
  }
}
