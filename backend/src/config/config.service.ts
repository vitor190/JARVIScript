import { Inject, Injectable } from '@nestjs/common';
import { erroAtalho } from '../../../shared/atalho.js';
import type { Ajustes, RespostaConfig } from '../../../shared/tipos.js';
import { ChaveIa } from '../assistente/chave.js';
import { CotasIa } from '../assistente/cotas.js';
import { modeloGratis } from '../assistente/openrouter.js';
import { BANCO, Banco } from '../banco/banco.js';
import { EventosJarvis } from '../eventos.js';
import { ErroRegra } from '../tarefas/regras.js';

/** Valores usados quando o ajuste ainda não foi salvo. */
export const AJUSTES_PADRAO: Readonly<Ajustes> = {
  usarIa: true,
  modelo: 'openrouter/free',
  modoEscuta: 'sempre',
  microfone: null,
  vozLigada: true,
  velocidade: 1,
  tratamento: 'senhor',
  saudacao: true,
  atalho: 'Ctrl+Shift+J',
  iniciarComWindows: true,
  boasVindasConcluidas: false,
};

export { LIMITE_DIARIO_IA } from '../assistente/cotas.js';
export { modeloGratis };

type Validador = (valor: unknown) => string | null;

const texto = (min: number, max: number, rotulo: string): Validador => (v) =>
  typeof v === 'string' && v.trim().length >= min && v.trim().length <= max
    ? null
    : `${rotulo} precisa ser um texto de ${min} a ${max} caracteres.`;
const booleano = (rotulo: string): Validador => (v) =>
  typeof v === 'boolean' ? null : `${rotulo} precisa ser true ou false.`;

const VALIDADORES: Record<keyof Ajustes, Validador> = {
  usarIa: booleano('"usarIa"'),
  modelo: (v) =>
    typeof v === 'string' && modeloGratis(v)
      ? null
      : 'Só são aceitos modelos grátis: "openrouter/free" ou um modelo terminado em ":free".',
  modoEscuta: (v) => (v === 'sempre' || v === 'atalho' ? null : '"modoEscuta" precisa ser "sempre" ou "atalho".'),
  microfone: (v) => (v === null || (typeof v === 'string' && v.length <= 500) ? null : '"microfone" precisa ser um texto ou null.'),
  vozLigada: booleano('"vozLigada"'),
  velocidade: (v) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0.5 && v <= 2 ? null : '"velocidade" precisa ser um número de 0.5 a 2.',
  tratamento: texto(1, 40, '"tratamento"'),
  saudacao: booleano('"saudacao"'),
  atalho: erroAtalho,
  iniciarComWindows: booleano('"iniciarComWindows"'),
  boasVindasConcluidas: booleano('"boasVindasConcluidas"'),
};

/** Valida um PATCH de ajustes. Campos desconhecidos são recusados. */
export function validarAjustes(corpo: unknown): Partial<Ajustes> {
  if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) {
    throw new ErroRegra('Envie um objeto JSON com os ajustes.');
  }
  const saida: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(corpo)) {
    const validar = Object.hasOwn(VALIDADORES, chave) ? VALIDADORES[chave as keyof Ajustes] : undefined;
    if (!validar) {
      throw new ErroRegra(`Ajuste desconhecido: "${chave}". Aceitos: ${Object.keys(VALIDADORES).join(', ')}.`);
    }
    const erro = validar(valor);
    if (erro) throw new ErroRegra(erro);
    saida[chave] = typeof valor === 'string' && chave !== 'microfone' ? valor.trim() : valor;
  }
  return saida as Partial<Ajustes>;
}

@Injectable()
export class ConfigService {
  /** Aviso do processo principal quando o atalho não pôde ser registrado (só na memória). */
  private avisoAtalho: string | null = null;

  constructor(
    @Inject(BANCO) private readonly banco: Banco,
    @Inject(EventosJarvis) private readonly eventos: EventosJarvis,
    @Inject(ChaveIa) private readonly chave: ChaveIa,
    @Inject(CotasIa) private readonly cotas: CotasIa,
  ) {}

  /** Ajustes salvos por cima dos padrões. Valores salvos que não valem mais são ignorados. */
  ajustes(): Ajustes {
    const linhas = this.banco.db.prepare('SELECT chave, valor FROM config').all() as { chave: string; valor: string }[];
    const ajustes: Record<string, unknown> = { ...AJUSTES_PADRAO };
    for (const { chave, valor } of linhas) {
      const validar = Object.hasOwn(VALIDADORES, chave) ? VALIDADORES[chave as keyof Ajustes] : undefined;
      if (!validar) continue;
      try {
        const lido: unknown = JSON.parse(valor);
        if (validar(lido) === null) ajustes[chave] = lido;
      } catch {
        // valor corrompido: fica o padrão
      }
    }
    return ajustes as unknown as Ajustes;
  }

  resposta(): RespostaConfig {
    return { ...this.ajustes(), temChave: this.chave.tem, usoIa: this.cotas.uso(), avisoAtalho: this.avisoAtalho };
  }

  /** O processo principal conta se o atalho foi registrado; Ajustes mostra o aviso (evento `config`). */
  definirAvisoAtalho(aviso: string | null): void {
    if (aviso === this.avisoAtalho) return;
    this.avisoAtalho = aviso;
    this.eventos.emit('config');
  }

  alterar(corpo: unknown): RespostaConfig {
    const novos = validarAjustes(corpo);
    const gravar = this.banco.db.prepare(
      'INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
    );
    this.banco.transacao(() => {
      for (const [chave, valor] of Object.entries(novos)) gravar.run(chave, JSON.stringify(valor));
    });
    if (Object.keys(novos).length > 0) this.eventos.emit('config');
    return this.resposta();
  }
}
