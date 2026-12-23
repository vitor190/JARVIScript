import { Inject, Injectable } from '@nestjs/common';
import { carimboLocal, diaDoMes, momentoLocal, somarMinutos } from '../../../shared/datas.js';
import type { Repeticao, Tarefa } from '../../../shared/tipos.js';
import { BANCO, Banco } from '../banco/banco.js';
import { EventosJarvis } from '../eventos.js';
import { RELOGIO } from '../relogio.js';
import type { Relogio } from '../relogio.js';
import {
  ErroRegra,
  calcularLembrarEm,
  dataParaHoraSemData,
  lembretePadrao,
  proximaOcorrencia,
  validarAdiamento,
  validarCampos,
} from './regras.js';

/** Tarefa não encontrada (ou excluída). */
export class ErroNaoEncontrado extends Error {}

/** Linha da tabela: a Tarefa mais os campos internos, que nunca saem pela API. */
interface LinhaTarefa extends Tarefa {
  diaMensal: number | null;
  excluidaEm: string | null;
}

export interface ResultadoConclusao {
  tarefa: Tarefa;
  /** Próxima ocorrência criada, quando a tarefa repete. */
  proxima: Tarefa | null;
}

const COLUNAS_PUBLICAS =
  'id, titulo, descricao, data, hora, prioridade, repeticao, lembreteMin, lembrarEm, lembradoEm, status, criadaEm, concluidaEm';

/** Tira os campos internos (diaMensal, excluidaEm). */
function publica(linha: LinhaTarefa): Tarefa {
  const { diaMensal: _d, excluidaEm: _e, ...tarefa } = linha;
  return { ...tarefa };
}

@Injectable()
export class TarefasService {
  constructor(
    @Inject(BANCO) private readonly banco: Banco,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
  ) {}

  /** Momento atual, AAAA-MM-DDTHH:MM. */
  private agora(): string {
    return momentoLocal(this.relogio.agora());
  }

  private mudou(): void {
    this.eventos.emit('tarefas');
  }

  private linha(id: number): LinhaTarefa {
    const linha = this.banco.db
      .prepare('SELECT * FROM tarefas WHERE id = ? AND excluidaEm IS NULL')
      .get(id) as LinhaTarefa | undefined;
    if (!linha) throw new ErroNaoEncontrado(`Não achei a tarefa ${id}.`);
    return { ...linha };
  }

  /** Lista as tarefas não excluídas. Com período, só as que têm data dentro dele (inclusive). */
  listar(de?: string, ate?: string): Tarefa[] {
    const condicoes = ['excluidaEm IS NULL'];
    const valores: string[] = [];
    if (de) {
      condicoes.push('data >= ?');
      valores.push(de);
    }
    if (ate) {
      condicoes.push('data <= ?');
      valores.push(ate);
    }
    const linhas = this.banco.db
      .prepare(
        `SELECT ${COLUNAS_PUBLICAS} FROM tarefas WHERE ${condicoes.join(' AND ')}
         ORDER BY data IS NULL, data, hora IS NULL, hora, id`,
      )
      .all(...valores) as unknown as Tarefa[];
    return linhas.map((t) => ({ ...t }));
  }

  obter(id: number): Tarefa {
    return publica(this.linha(id));
  }

  criar(corpo: unknown): Tarefa {
    const v = validarCampos(corpo, true);
    const agora = this.agora();
    const hora = v.hora ?? null;
    const data = v.data ?? (hora ? dataParaHoraSemData(hora, agora) : null);
    const lembreteMin = v.lembreteMin !== undefined ? v.lembreteMin : lembretePadrao(hora);
    const nova = {
      titulo: v.titulo!,
      descricao: v.descricao ?? '',
      data,
      hora,
      prioridade: v.prioridade ?? 'normal',
      repeticao: v.repeticao ?? 'nenhuma',
      lembreteMin,
      lembrarEm: calcularLembrarEm({ data, hora, lembreteMin }, agora),
      diaMensal: data ? diaDoMes(data) : null,
    };
    const id = this.inserir(nova, carimboLocal(this.relogio.agora()));
    this.mudou();
    return this.obter(id);
  }

  private inserir(
    t: Pick<LinhaTarefa, 'titulo' | 'descricao' | 'data' | 'hora' | 'prioridade' | 'repeticao' | 'lembreteMin' | 'lembrarEm' | 'diaMensal'>,
    criadaEm: string,
  ): number {
    const r = this.banco.db
      .prepare(
        `INSERT INTO tarefas (titulo, descricao, data, hora, prioridade, repeticao, lembreteMin, lembrarEm, diaMensal, criadaEm)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(t.titulo, t.descricao, t.data, t.hora, t.prioridade, t.repeticao, t.lembreteMin, t.lembrarEm, t.diaMensal, criadaEm);
    return Number(r.lastInsertRowid);
  }

  /** Altera só os campos enviados; `null` limpa data ou hora. Mudar data, hora ou antecedência rearma o lembrete. */
  alterar(id: number, corpo: unknown): Tarefa {
    const v = validarCampos(corpo, false);
    const atual = this.linha(id);
    const agora = this.agora();

    let data = v.data !== undefined ? v.data : atual.data;
    let hora = v.hora !== undefined ? v.hora : atual.hora;
    // Limpar a data sem mandar hora tira a hora também: hora sem dia não existe.
    if (v.data === null && v.hora === undefined) hora = null;
    // Hora sem data: hoje, se ainda não passou; senão, amanhã.
    if (hora !== null && data === null) data = dataParaHoraSemData(hora, agora);
    const lembreteMin = v.lembreteMin !== undefined ? v.lembreteMin : atual.lembreteMin;

    const rearmar = data !== atual.data || hora !== atual.hora || lembreteMin !== atual.lembreteMin;
    const diaMensal = data !== atual.data ? (data ? diaDoMes(data) : null) : atual.diaMensal;

    this.banco.db
      .prepare(
        `UPDATE tarefas SET titulo = ?, descricao = ?, data = ?, hora = ?, prioridade = ?, repeticao = ?,
           lembreteMin = ?, lembrarEm = ?, lembradoEm = ?, diaMensal = ? WHERE id = ?`,
      )
      .run(
        v.titulo ?? atual.titulo,
        v.descricao ?? atual.descricao,
        data,
        hora,
        v.prioridade ?? atual.prioridade,
        v.repeticao ?? atual.repeticao,
        lembreteMin,
        rearmar ? calcularLembrarEm({ data, hora, lembreteMin }, agora) : atual.lembrarEm,
        rearmar ? null : atual.lembradoEm,
        diaMensal,
        id,
      );
    this.mudou();
    return this.obter(id);
  }

  /** Conclui. Se a tarefa repete, cria a próxima ocorrência, pulando as que ficaram no passado. */
  concluir(id: number): ResultadoConclusao {
    const atual = this.linha(id);
    if (atual.status === 'concluida') throw new ErroRegra(`A tarefa "${atual.titulo}" já está concluída.`);
    const instante = this.relogio.agora();
    const agora = momentoLocal(instante);

    const proximaId = this.banco.transacao(() => {
      this.banco.db
        .prepare(`UPDATE tarefas SET status = 'concluida', concluidaEm = ? WHERE id = ?`)
        .run(carimboLocal(instante), id);
      const data = proximaOcorrencia(atual, agora);
      if (data === null) return null;
      return this.inserir(
        {
          ...atual,
          data,
          lembrarEm: calcularLembrarEm({ data, hora: atual.hora, lembreteMin: atual.lembreteMin }, agora),
          repeticao: atual.repeticao as Repeticao,
        },
        carimboLocal(instante),
      );
    });
    this.mudou();
    return { tarefa: this.obter(id), proxima: proximaId === null ? null : this.obter(proximaId) };
  }

  reabrir(id: number): Tarefa {
    const atual = this.linha(id);
    if (atual.status === 'pendente') throw new ErroRegra(`A tarefa "${atual.titulo}" já está pendente.`);
    this.banco.db.prepare(`UPDATE tarefas SET status = 'pendente', concluidaEm = NULL WHERE id = ?`).run(id);
    this.mudou();
    return this.obter(id);
  }

  /** Exclusão reversível: marca `excluidaEm`. */
  excluir(id: number): Tarefa {
    const tarefa = this.obter(id);
    const instante = this.relogio.agora();
    const carimbo = `${carimboLocal(instante)}.${String(instante.getMilliseconds()).padStart(3, '0')}`;
    this.banco.db.prepare('UPDATE tarefas SET excluidaEm = ? WHERE id = ?').run(carimbo, id);
    this.mudou();
    return tarefa;
  }

  /** Recupera a última tarefa excluída. */
  desfazer(): Tarefa {
    const linha = this.banco.db
      .prepare('SELECT id FROM tarefas WHERE excluidaEm IS NOT NULL ORDER BY excluidaEm DESC, id DESC LIMIT 1')
      .get() as { id: number } | undefined;
    if (!linha) throw new ErroNaoEncontrado('Não há tarefa excluída para recuperar.');
    this.banco.db.prepare('UPDATE tarefas SET excluidaEm = NULL WHERE id = ?').run(linha.id);
    this.mudou();
    return this.obter(linha.id);
  }

  /** Soneca: o lembrete toca de novo daqui a `minutos` (`lembrarEm` = agora + minutos, `lembradoEm` = null). */
  adiar(id: number, minutos: unknown): Tarefa {
    const m = validarAdiamento(minutos);
    this.linha(id);
    const lembrarEm = somarMinutos(this.agora(), m);
    this.banco.db.prepare('UPDATE tarefas SET lembrarEm = ?, lembradoEm = NULL WHERE id = ?').run(lembrarEm, id);
    this.mudou();
    return this.obter(id);
  }
}
