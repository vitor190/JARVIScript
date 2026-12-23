// Cotas da OpenRouter grátis (seção 2 da spec): 50 pedidos por dia, zerando à meia-noite UTC,
// e 20 por minuto. Guarda o contador do dia, o bloqueio por dia e os modelos que recusaram o
// formato estruturado na tabela `config` (chaves `ia.*`, que a API de ajustes não aceita nem mostra).
// O bloqueio de 60 s do 429 por minuto fica só na memória.
import { Inject, Injectable } from '@nestjs/common';
import { BANCO, Banco } from '../banco/banco.js';
import { EventosJarvis } from '../eventos.js';
import { RELOGIO } from '../relogio.js';
import type { Relogio } from '../relogio.js';

/** Limite diário de pedidos do plano grátis da OpenRouter. */
export const LIMITE_DIARIO_IA = 50;
/** Espera depois de um 429 por minuto. */
export const ESPERA_POR_MINUTO_MS = 60_000;

const CHAVE_USO = 'ia.uso';
const CHAVE_BLOQUEIO_DIA = 'ia.bloqueioDia';
const CHAVE_SEM_SCHEMA = 'ia.semSchema';

export type Bloqueio = { motivo: 'dia' | 'minuto'; ate: Date };

/** Dia em UTC (AAAA-MM-DD): é nele que a OpenRouter conta os pedidos. */
export function diaUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Próxima meia-noite UTC depois de `d`. */
export function proximaMeiaNoiteUtc(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
}

@Injectable()
export class CotasIa {
  private bloqueioMinutoAte = 0;

  constructor(
    @Inject(BANCO) private readonly banco: Banco,
    @Inject(RELOGIO) private readonly relogio: Relogio,
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
  ) {}

  private ler<T>(chave: string): T | null {
    const linha = this.banco.db.prepare('SELECT valor FROM config WHERE chave = ?').get(chave) as
      | { valor: string }
      | undefined;
    if (!linha) return null;
    try {
      return JSON.parse(linha.valor) as T;
    } catch {
      return null;
    }
  }

  private gravar(chave: string, valor: unknown): void {
    this.banco.db
      .prepare('INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor')
      .run(chave, JSON.stringify(valor));
  }

  /** Pedidos feitos hoje (dia UTC), de 50. */
  uso(): { hoje: number; limite: number } {
    const salvo = this.ler<{ dia: string; pedidos: number }>(CHAVE_USO);
    const hoje = salvo && salvo.dia === diaUtc(this.relogio.agora()) && Number.isInteger(salvo.pedidos) ? salvo.pedidos : 0;
    return { hoje, limite: LIMITE_DIARIO_IA };
  }

  /** Conta um pedido enviado à OpenRouter (cada tentativa conta, como lá) e avisa a tela. */
  registrarPedido(): void {
    const hoje = this.uso().hoje + 1;
    this.gravar(CHAVE_USO, { dia: diaUtc(this.relogio.agora()), pedidos: hoje });
    this.eventos.emit('config');
  }

  /** Se a IA está bloqueada agora, por quê e até quando. */
  bloqueio(): Bloqueio | null {
    const agora = this.relogio.agora();
    const diaBloqueado = this.ler<string>(CHAVE_BLOQUEIO_DIA);
    if (diaBloqueado === diaUtc(agora) || this.uso().hoje >= LIMITE_DIARIO_IA) {
      return { motivo: 'dia', ate: proximaMeiaNoiteUtc(agora) };
    }
    if (agora.getTime() < this.bloqueioMinutoAte) return { motivo: 'minuto', ate: new Date(this.bloqueioMinutoAte) };
    return null;
  }

  /** 429 por minuto: não tenta de novo pelos próximos 60 s. */
  bloquearMinuto(): void {
    this.bloqueioMinutoAte = this.relogio.agora().getTime() + ESPERA_POR_MINUTO_MS;
  }

  /** 429 `per-day`: não tenta de novo até a próxima meia-noite UTC. */
  bloquearDia(): void {
    this.gravar(CHAVE_BLOQUEIO_DIA, diaUtc(this.relogio.agora()));
    this.eventos.emit('config');
  }

  /** O modelo já recusou `response_format: json_schema` uma vez? */
  semSchema(modelo: string): boolean {
    const lista = this.ler<string[]>(CHAVE_SEM_SCHEMA);
    return Array.isArray(lista) && lista.includes(modelo);
  }

  lembrarSemSchema(modelo: string): void {
    const lista = this.ler<string[]>(CHAVE_SEM_SCHEMA);
    const nova = Array.isArray(lista) ? lista.filter((m) => typeof m === 'string') : [];
    if (!nova.includes(modelo)) nova.push(modelo);
    this.gravar(CHAVE_SEM_SCHEMA, nova.slice(-20));
  }
}
